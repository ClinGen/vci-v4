import { describe, expect, it } from "vitest";
import { emptyPeDraft, type FunctionalEvidenceRecord, type InformativeVariantRecord, type PeDraft } from "../../lib/curationDocument";
import { DEMO_RESOLVED_VARIANT, DEMO_TRANSCRIPT_TABLES } from "../../lib/demoData";
import { misAminoAcidTotal, misSpliceTotal } from "../../lib/scoring";
import { recordOpened } from "../actions";
import { makeStore } from "../index";
import { openRecord } from "../openRecord";
import { startPredictedEffectScoring } from "../predictedEffect";
import { functionalEvidenceAdded, setPeField, transcriptsFetchSucceeded, variantTypeChosen } from "../slices/predictedEffect";
import { setExonPresence } from "../slices/record";
import {
  PE_FAMILY_CODES,
  maneTranscriptFrom,
  peSectionScoresFrom,
  predictedEffectRawScoreFor,
  predictedEffectScoresFrom,
  selectFunctionalContributions,
  selectFunctionalSnapshot,
  selectInformativeSnapshot,
  selectIsPredictedEffectScoringActive,
  selectManeSelectRow,
  selectManeTranscript,
  selectPeDraftAutoUnmarkDeps,
  selectPeFamilyNoteCodes,
  selectPeSectionScores,
  selectPredictedEffectAutoUnmarkDeps,
  selectPredictedEffectRawScore,
  selectPredictedEffectScores,
  selectPredictedEffectSnapshot,
  selectVariantTypeSuggestion,
} from "./predictedEffect";

function fxn(points: number, overrides: Partial<FunctionalEvidenceRecord> = {}): FunctionalEvidenceRecord {
  return {
    id: `fxn-${points}-${Math.random()}`,
    kind: "model-organism",
    pathway: "",
    source: "",
    sourcePmidVerifyStatus: "",
    assayId: "",
    functionalReadout: "",
    numBenignControls: "",
    numPathogenicControls: "",
    resultRange: "",
    modelOrganism: "Mouse",
    manualPoints: String(points),
    includeInScore: true,
    comment: "",
    ...overrides,
  };
}

const variant = (classification: string, overrides: Partial<InformativeVariantRecord> = {}): InformativeVariantRecord => ({
  id: `inf-${classification}-${Math.random()}`,
  variantId: "CA1",
  classification,
  pathway: "",
  aaCategory: "",
  ...overrides,
});

const draftWith = (overrides: Partial<PeDraft>): PeDraft => ({ ...emptyPeDraft(), ...overrides });

// Nonsense, NMD predicted, no rescue start codon: NUL_ family, +6.0.
const NUL = draftWith({ variantType: "nonsense", nulNmd: "predicted", nulAltStart: "none", nulLofMechanism: "established" });
// Nonsense, NMD not predicted, >50% of protein: CDS_ family, +6.0.
const CDS = draftWith({ variantType: "nonsense", nulNmd: "not-predicted", nulProteinImpact: ">50", nulLofMechanism: "established" });

describe("before a variant type is chosen", () => {
  it("scores nothing", () => {
    const s = predictedEffectScoresFrom(emptyPeDraft(), "all");
    expect(s).toMatchObject({
      misAaResult: null,
      misSplResult: null,
      misWinner: null,
      peInitialScore: null,
      peInitialCode: null,
      peModScore: null,
      peSplCombined: null,
      peSplCaps: null,
      peUsesExonPresence: false,
      peFxnCode: null,
      peFxnPoints: 0,
      peInfCode: null,
      peCmpScore: 0,
      peParentCode: null,
      peCombinedPredFxnDisplay: null,
      peTotalScore: null,
    });
    expect(peSectionScoresFrom(emptyPeDraft(), s)).toEqual({ predictedEffect: null, functional: null, informative: null });
  });
});

describe("nonsense", () => {
  it("scores the NUL_ path through the Molecular Mechanism matrix with the shared exon answer", () => {
    expect(predictedEffectScoresFrom(NUL, "all")).toMatchObject({
      peInitialScore: 6,
      peInitialCode: "NUL_PRD",
      peModScore: 6,
      peUsesExonPresence: true,
      peFxnCode: "NUL_FXN",
      peInfCode: "NUL_INF",
      peParentCode: "NUL",
      peCombinedPredFxn: 6,
      peCombinedPredFxnDisplay: 6,
      peTotalScore: 6,
    });
    expect(predictedEffectScoresFrom({ ...NUL, nulLofMechanism: "likely" }, "most").peModScore).toBe(1.5);
  });

  it("waits for the exon answer before the prediction counts", () => {
    const s = predictedEffectScoresFrom(NUL, "");
    expect([s.peModScore, s.peCombinedPredFxnDisplay]).toEqual([null, null]);
    // As in the prototype, the total treats the missing prediction as 0.
    expect(s.peTotalScore).toBe(0);
  });

  it("caps prediction + functional at +10 for NUL_ and +9 for CDS_, and the total at +10", () => {
    const functionalEvidence = [fxn(4), fxn(4)];
    const nul = predictedEffectScoresFrom({ ...NUL, functionalEvidence }, "all");
    expect([nul.peFxnPoints, nul.peCombinedPredFxn, nul.peTotalScore]).toEqual([8, 10, 10]);
    const cds = predictedEffectScoresFrom({ ...CDS, functionalEvidence }, "all");
    expect([cds.peInitialCode, cds.peFxnCode, cds.peInfCode, cds.peParentCode]).toEqual(["CDS_PRD", "CDS_FXN", "CDS_INF", "CDS"]);
    expect([cds.peCombinedPredFxn, cds.peTotalScore]).toEqual([9, 9]);
    const withBenign = predictedEffectScoresFrom({ ...CDS, functionalEvidence, informativeVariants: [variant("Benign")] }, "all");
    expect([withBenign.peCmpScore, withBenign.peTotalScore]).toEqual([-2, 7]);
    const withPathogenic = predictedEffectScoresFrom({ ...CDS, functionalEvidence, informativeVariants: [variant("Pathogenic")] }, "all");
    expect(withPathogenic.peTotalScore).toBe(10);
  });

  it("doesn't ask the exon question when the initial score isn't positive", () => {
    const s = predictedEffectScoresFrom({ ...CDS, nulProteinImpact: "<10" }, "few");
    expect([s.peInitialScore, s.peModScore, s.peUsesExonPresence]).toEqual([0, 0, false]);
  });

  it("counts nothing for Functional or Informative under ND / NA", () => {
    const s = predictedEffectScoresFrom(
      { ...NUL, functionalEvidence: [fxn(4)], fxnStatus: "nd", informativeVariants: [variant("Pathogenic")], infStatus: "na" },
      "all",
    );
    expect([s.peFxnPoints, s.peCmpScore, s.infParentEffective]).toEqual([0, 2, null]);
  });
});

describe("canonical splice", () => {
  it("combines the prediction with the splicing assay and caps the likely path at +9 / +10", () => {
    const draft = draftWith({
      variantType: "canonical-splice",
      splAssessment: "likely",
      splNmd: "predicted",
      splLofMechanism: "established",
      splSpaAssessment: "substantial",
      functionalEvidence: [fxn(4), fxn(4)],
      informativeVariants: [variant("Pathogenic")],
    });
    const s = predictedEffectScoresFrom(draft, "all");
    expect([s.peInitialCode, s.peModScore, s.peFxnCode, s.peInfCode, s.peParentCode]).toEqual(["SPL_PRD", 6, "SPL_FXN", "SPL_INF", "SPL"]);
    expect(s.peSplCombined).toEqual({ spaDelta: -1.5, combined: 4.5, reconsider: false });
    expect(s.peSplCaps).toEqual({ fxnCap: [-8, 8], combinedCap: [-8, 9], finalCap: [-8, 10] });
    expect([s.peCombinedPredFxn, s.peTotalScore]).toEqual([9, 10]);
  });

  it("caps Functional at 0.0 on the unlikely path, so nothing raises the score", () => {
    const draft = draftWith({
      variantType: "canonical-splice",
      splAssessment: "unlikely",
      splSpaAssessment: "incomplete-or-no",
      functionalEvidence: [fxn(4), fxn(4)],
      informativeVariants: [variant("Pathogenic")],
    });
    const s = predictedEffectScoresFrom(draft, "all");
    expect([s.peInitialScore, s.peModScore, s.peUsesExonPresence]).toEqual([-1, -1, false]);
    expect(s.peSplCombined).toEqual({ spaDelta: -2, combined: -3, reconsider: false });
    expect([s.peFxnPoints, s.peCombinedPredFxn, s.peTotalScore]).toEqual([0, -3, -1]);
  });

  it("shows the combined value only once the assay-combined prediction exists", () => {
    const s = predictedEffectScoresFrom(draftWith({ variantType: "canonical-splice", splAssessment: "likely" }), "all");
    expect([s.peModScore, s.peCombinedPredFxnDisplay]).toEqual([null, null]);
  });
});

describe("missense", () => {
  const MISSENSE = draftWith({ variantType: "missense", misAaPredictor: "REVEL", misAaScore: "0.95" });
  const YELLOW = { misSplImpact: "likely", misSplSubpath: "yellow", misSplLofMechanism: "established" };

  it("scores both pathways from scoring.ts with the shared exon answer", () => {
    const draft = { ...MISSENSE, ...YELLOW };
    const s = predictedEffectScoresFrom(draft, "most");
    expect(s.misAaResult).toEqual(misAminoAcidTotal({ ...draft, exonPresence: "most" }));
    expect(s.misSplResult).toEqual(misSpliceTotal({ ...draft, exonPresence: "most" }));
    expect(s.misAaResult?.modified).toBe(2);
    expect([s.peInitialCode, s.peModScore, s.peInfCode, s.peSplCombined]).toEqual([null, null, null, null]);
    expect(s.peFxnCode).toBe("MIS_FXN");
  });

  it("applies the higher pathway, ties and a non-positive splice total going to MIS", () => {
    const aaWins = predictedEffectScoresFrom({ ...MISSENSE, ...YELLOW }, "all");
    expect([aaWins.misAaResult?.total, aaWins.misSplResult?.total, aaWins.misWinner, aaWins.peParentCode, aaWins.peTotalScore]).toEqual([4, 3, "MIS", "MIS", 4]);
    const splWins = predictedEffectScoresFrom({ ...MISSENSE, ...YELLOW, misAaScore: "0.5" }, "all");
    expect([splWins.misAaResult?.total, splWins.misWinner, splWins.peTotalScore]).toEqual([0, "SPL", 3]);
    const noSplice = predictedEffectScoresFrom(MISSENSE, "all");
    expect([noSplice.misSplResult?.total, noSplice.misWinner]).toEqual([null, "MIS"]);
  });

  it("asks the exon question while either pathway's initial score is positive", () => {
    expect(predictedEffectScoresFrom(MISSENSE, "").peUsesExonPresence).toBe(true);
    expect(predictedEffectScoresFrom({ ...MISSENSE, misAaScore: "0.5" }, "").peUsesExonPresence).toBe(false);
    expect(predictedEffectScoresFrom({ ...MISSENSE, misAaScore: "0.5", ...YELLOW }, "").peUsesExonPresence).toBe(true);
    expect(predictedEffectScoresFrom({ ...MISSENSE, misAaScore: "0.5", misSplImpact: "uncertain" }, "").peUsesExonPresence).toBe(false);
  });

  it("reports each pathway's informative value under its own ND / NA choice", () => {
    const draft = { ...MISSENSE, ...YELLOW, infAaStatus: "nd" as const };
    const s = predictedEffectScoresFrom(draft, "all");
    expect([s.infAaEffective, s.infSplEffective]).toEqual([null, 0]);
  });

  it("publishes no single Predicted Effect or Functional score, only the parent code's total", () => {
    const draft = { ...MISSENSE, ...YELLOW };
    expect(peSectionScoresFrom(draft, predictedEffectScoresFrom(draft, "all"))).toEqual({
      predictedEffect: null,
      functional: null,
      informative: { code: "MIS", value: 4 },
    });
  });
});

describe("section scores", () => {
  it("publishes the prediction, the functional points and the total for nonsense", () => {
    const draft = { ...NUL, functionalEvidence: [fxn(2)], informativeVariants: [variant("Likely Pathogenic")] };
    expect(peSectionScoresFrom(draft, predictedEffectScoresFrom(draft, "all"))).toEqual({
      predictedEffect: { code: "NUL_PRD", value: 6 },
      functional: { code: "NUL_FXN", value: 2 },
      informative: { code: "NUL", value: 9 },
    });
  });
});

describe("raw scores per code", () => {
  const raw = (draft: PeDraft, exon = "all") => {
    const scores = predictedEffectScoresFrom(draft, exon);
    return Object.fromEntries(PE_FAMILY_CODES.map((code) => [code, predictedEffectRawScoreFor(code, draft, scores)]));
  };
  const allNull = Object.fromEntries(PE_FAMILY_CODES.map((code) => [code, null]));

  it("is null everywhere before a type, and for codes outside the family", () => {
    expect(raw(emptyPeDraft())).toEqual(allNull);
    expect(predictedEffectRawScoreFor("POP_FRQ", NUL, predictedEffectScoresFrom(NUL, "all"))).toBeNull();
  });

  it("fills the active nonsense family's codes, Functional only once evidence exists", () => {
    expect(raw(NUL)).toEqual({ ...allNull, NUL_PRD: 6, NUL_INF: 0 });
    expect(raw({ ...NUL, functionalEvidence: [fxn(2)] })).toEqual({ ...allNull, NUL_PRD: 6, NUL_FXN: 2, NUL_INF: 0 });
    expect(raw({ ...CDS, functionalEvidence: [fxn(0)] })).toEqual({ ...allNull, CDS_PRD: 6, CDS_FXN: 0, CDS_INF: 0 });
  });

  it("fills canonical splice's codes, SPL_SPA from the assay step", () => {
    const draft = draftWith({ variantType: "canonical-splice", splAssessment: "likely", splNmd: "predicted", splLofMechanism: "established", splSpaAssessment: "substantial" });
    expect(raw(draft)).toEqual({ ...allNull, SPL_PRD: 6, SPL_SPA: -1.5, SPL_INF: 0 });
  });

  it("fills missense's codes from both pathways", () => {
    const draft = draftWith({
      variantType: "missense",
      misAaScore: "0.95",
      misSplImpact: "likely",
      misSplSubpath: "yellow",
      misSplLofMechanism: "established",
      misSplAssay: "full",
      functionalEvidence: [fxn(1, { pathway: "aa" })],
    });
    expect(raw(draft)).toEqual({ ...allNull, MIS_PRD: 4, MIS_FXN: 1, MIS_INF: 0, SPL_PRD: 3, SPL_SPA: 3, SPL_INF: 0 });
  });

  it("reads SPL_SPA as 0.0 on missense's likely paths before the assay is answered, as the prototype does", () => {
    const draft = draftWith({ variantType: "missense", misSplImpact: "likely", misSplSubpath: "yellow" });
    expect(raw(draft, "").SPL_SPA).toBe(0);
    expect(raw({ ...draft, misSplImpact: "uncertain", misSplSubpath: "" }).SPL_SPA).toBeNull();
  });
});

describe("store selectors", () => {
  function openDemo() {
    const store = makeStore();
    store.dispatch(openRecord(DEMO_RESOLVED_VARIANT));
    return store;
  }

  it("scores the open record's draft with its exon answer", () => {
    const store = openDemo();
    expect(selectIsPredictedEffectScoringActive(store.getState())).toBe(false);
    store.dispatch(startPredictedEffectScoring());
    expect(selectIsPredictedEffectScoringActive(store.getState())).toBe(true);
    // Demo REVEL 0.368 is 0.0 points: nothing for the exon answer to scale.
    const s = selectPredictedEffectScores(store.getState());
    expect([s.misAaResult?.initial, s.misAaResult?.total, s.misWinner, s.peUsesExonPresence]).toEqual([0, 0, "MIS", false]);
    store.dispatch(variantTypeChosen({ variantType: "nonsense", revel: null }));
    store.dispatch(setPeField({ field: "nulNmd", value: "predicted" }));
    store.dispatch(setPeField({ field: "nulAltStart", value: "none" }));
    store.dispatch(setPeField({ field: "nulLofMechanism", value: "established" }));
    store.dispatch(setExonPresence({ value: "most", tabLabel: "Clinical and Locus" }));
    expect(selectPredictedEffectScores(store.getState()).peModScore).toBe(3);
    expect(selectPredictedEffectRawScore(store.getState(), "NUL_PRD")).toBe(3);
    expect(selectPeSectionScores(store.getState()).predictedEffect).toEqual({ code: "NUL_PRD", value: 3 });
  });

  it("counts the exon answer in Predicted Effect's snapshot and reopen deps only while it changes a score", () => {
    const store = openDemo();
    store.dispatch(variantTypeChosen({ variantType: "nonsense", revel: null }));
    store.dispatch(setPeField({ field: "nulNmd", value: "not-predicted" }));
    store.dispatch(setPeField({ field: "nulProteinImpact", value: "<10" }));
    const before = selectPredictedEffectSnapshot(store.getState());
    store.dispatch(setExonPresence({ value: "all", tabLabel: "Clinical and Locus" }));
    expect(selectPredictedEffectSnapshot(store.getState())).toBe(before);
    expect(selectPredictedEffectAutoUnmarkDeps(store.getState())[1]).toBeNull();

    store.dispatch(setPeField({ field: "nulProteinImpact", value: ">50" }));
    const withScore = selectPredictedEffectSnapshot(store.getState());
    store.dispatch(setExonPresence({ value: "most", tabLabel: "Clinical and Locus" }));
    expect(selectPredictedEffectSnapshot(store.getState())).not.toBe(withScore);
    expect(selectPredictedEffectAutoUnmarkDeps(store.getState())).toEqual([selectPeDraftAutoUnmarkDeps(store.getState())[0], "most"]);
  });

  it("keeps each tab's snapshot to its own inputs", () => {
    const store = openDemo();
    const pe = selectPredictedEffectSnapshot(store.getState());
    const inf = selectInformativeSnapshot(store.getState());
    const fx = selectFunctionalSnapshot(store.getState());
    store.dispatch(functionalEvidenceAdded(fxn(1)));
    store.dispatch(setPeField({ field: "fxnComment", value: "assay" }));
    expect(selectPredictedEffectSnapshot(store.getState())).toBe(pe);
    expect(selectInformativeSnapshot(store.getState())).toBe(inf);
    expect(selectFunctionalSnapshot(store.getState())).not.toBe(fx);
  });

  it("breaks functional evidence down per missense pathway and for one-code types", () => {
    const store = openDemo();
    const empty = selectFunctionalContributions(store.getState());
    expect([empty.aa.total, empty.splice.total, empty.single.total]).toEqual([0, 0, 0]);

    const strong = fxn(3, { id: "aa-strong", pathway: "aa", functionalReadout: "Enzyme activity" });
    const weak = fxn(1, { id: "aa-weak", pathway: "aa", functionalReadout: "enzyme activity " });
    const excluded = fxn(2, { id: "aa-excluded", pathway: "aa", includeInScore: false });
    const splice = fxn(-1, { id: "spl", pathway: "splice" });
    for (const entry of [strong, weak, excluded, splice]) store.dispatch(functionalEvidenceAdded(entry));

    const { aa, splice: spl, single } = selectFunctionalContributions(store.getState());
    // Same readout, same direction: only the strongest counts.
    expect(aa.total).toBe(3);
    expect(aa.statusByEntryId.get("aa-weak")).toEqual({ points: 1, counted: false, reason: "superseded" });
    expect(aa.statusByEntryId.get("aa-excluded")).toEqual({ points: 2, counted: false, reason: "excluded" });
    expect(aa.statusByEntryId.has("spl")).toBe(false);
    expect(spl.total).toBe(-1);
    // Every entry, whatever its pathway, for the one-code types.
    expect(single.total).toBe(2);
    expect(single.statusByEntryId.size).toBe(4);
    // Memoized on the evidence list.
    store.dispatch(setPeField({ field: "fxnComment", value: "assay" }));
    expect(selectFunctionalContributions(store.getState()).aa).toBe(aa);
  });

  it("offers the record's Predicted Effect codes as note tags", () => {
    const store = openDemo();
    expect(selectPeFamilyNoteCodes(store.getState())).toEqual([]);
    store.dispatch(variantTypeChosen({ variantType: "missense", revel: null }));
    expect(selectPeFamilyNoteCodes(store.getState())).toEqual(["MIS_PRD_", "SPL_PRD_", "SPL_SPA_", "MIS_FXN_", "SPL_FXN_", "MIS_INF_", "SPL_INF_"]);
    store.dispatch(variantTypeChosen({ variantType: "canonical-splice", revel: null }));
    expect(selectPeFamilyNoteCodes(store.getState())).toEqual(["SPL_PRD", "SPL_SPA", "SPL_FXN", "SPL_INF"]);
    store.dispatch(variantTypeChosen({ variantType: "nonsense", revel: null }));
    expect(selectPeFamilyNoteCodes(store.getState())).toEqual(["CDS_PRD", "CDS_FXN", "CDS_INF"]);
  });

  it("reads the suggestion and MANE Select transcript from the Ensembl VEP lookup", () => {
    const store = makeStore();
    store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
    expect([selectVariantTypeSuggestion(store.getState()), selectManeTranscript(store.getState()), selectManeSelectRow(store.getState())]).toEqual([
      null,
      null,
      null,
    ]);
    store.dispatch(transcriptsFetchSucceeded({ result: DEMO_TRANSCRIPT_TABLES, fetchedAt: 0, genomicHgvs: "x" }));
    expect(selectVariantTypeSuggestion(store.getState())?.type).toBe("missense");
    expect(selectManeTranscript(store.getState())).toEqual({ id: "ENST00000269305", label: "NM_000546.6:c.215C>G" });
    expect(selectManeSelectRow(store.getState())?.transcriptId).toBe("NM_000546.6");
  });

  it("labels the MANE transcript from the Ensembl row when there's no RefSeq one", () => {
    const ensemblOnly = { ...DEMO_TRANSCRIPT_TABLES, refSeqTranscripts: [] };
    expect(maneTranscriptFrom(ensemblOnly)).toEqual({ id: "ENST00000269305", label: "ENST00000269305.9:c.215C>G" });
    expect(maneTranscriptFrom(null)).toBeNull();
  });
});
