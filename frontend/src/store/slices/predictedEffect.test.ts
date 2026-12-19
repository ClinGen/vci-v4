import { describe, expect, it } from "vitest";
import { emptyPeDraft, type FunctionalEvidenceRecord, type InformativeVariantRecord } from "../../lib/curationDocument";
import { DEMO_CLINVAR_CODON_VARIANTS, DEMO_LDH_PREDICTORS, DEMO_RESOLVED_VARIANT, DEMO_TRANSCRIPT_TABLES } from "../../lib/demoData";
import type { LdhPredictorResult } from "../../lib/ldhClient";
import { recordOpened, variantTypeSwitchConfirmed } from "../actions";
import { makeStore } from "../index";
import { selectAuditEntries } from "./audit";
import {
  PE_DEPENDENT_FIELDS,
  codonVariantsFetchFailed,
  codonVariantsFetchStarted,
  codonVariantsFetchSucceeded,
  functionalEvidenceAdded,
  functionalEvidenceEdited,
  functionalEvidenceRemoved,
  informativeVariantAdded,
  informativeVariantEdited,
  informativeVariantRemoved,
  ldhFetchFailed,
  ldhFetchStarted,
  ldhFetchSucceeded,
  misAaPredictorChanged,
  selectCodonVariantsLookup,
  selectPeDraft,
  setPeCodeStatus,
  setPeField,
  transcriptsFetchFailed,
  transcriptsFetchStarted,
  transcriptsFetchSucceeded,
  variantTypeChosen,
  variantTypeConfirmed,
  variantTypeSuggested,
  variantTypeSwitchCancelled,
  variantTypeSwitchRequested,
} from "./predictedEffect";
import { selectVariantHgvs } from "./record";
import { setSavedSnapshot, startScoring } from "./status";

const REVEL = DEMO_LDH_PREDICTORS.predictors.REVEL;
const FETCHED_AT = Date.UTC(2026, 11, 18);

// A record opened without its external lookups (recordOpened, not
// openRecord), so each test controls what's loaded.
function openDemo() {
  const store = makeStore();
  store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
  return store;
}

type Store = ReturnType<typeof openDemo>;

const pe = (store: Store) => store.getState().predictedEffect;
const draft = (store: Store) => selectPeDraft(store.getState());

// The audit entries after Record created / Opened record.
function logged(store: Store) {
  return selectAuditEntries(store.getState())
    .slice(2)
    .map(({ action, detail, codes }) => ({ action, detail, codes }));
}

function fxnEntry(overrides: Partial<FunctionalEvidenceRecord> = {}): FunctionalEvidenceRecord {
  return {
    id: "fxn-1",
    kind: "literature",
    pathway: "",
    source: "12345",
    sourcePmidVerifyStatus: "",
    assayId: "",
    functionalReadout: "",
    numBenignControls: "",
    numPathogenicControls: "",
    resultRange: "",
    modelOrganism: "",
    manualPoints: "",
    includeInScore: true,
    comment: "",
    ...overrides,
  };
}

function infEntry(overrides: Partial<InformativeVariantRecord> = {}): InformativeVariantRecord {
  return { id: "inf-1", variantId: "CA123", classification: "Pathogenic", pathway: "", aaCategory: "", ...overrides };
}

describe("predictedEffect slice: the draft", () => {
  it("starts with an empty draft, nothing pending and no lookups", () => {
    const state = pe(openDemo());
    expect(state.draft).toEqual(emptyPeDraft());
    expect(state.pendingVariantType).toBeNull();
    expect(state.variantTypeAutoFillDone).toBe(false);
    for (const lookup of [state.transcripts, state.ldh, state.codonVariants]) {
      expect(lookup).toEqual({ status: "idle", data: null, error: "", fetchedAt: null });
    }
  });

  it("sets a field on its own when nothing depends on it", () => {
    const store = openDemo();
    store.dispatch(setPeField({ field: "nulAltStart", value: "predicted-rescue" }));
    store.dispatch(setPeField({ field: "nulAltStartFunction", value: ">50" }));
    store.dispatch(setPeField({ field: "prdComment", value: "NMD predicted" }));
    store.dispatch(setPeField({ field: "nulAltStart", value: "none" }));
    expect(draft(store)).toMatchObject({ nulAltStart: "none", nulAltStartFunction: ">50", prdComment: "NMD predicted" });
  });

  it("clears the answers below a branching answer when it changes", () => {
    const store = openDemo();
    const fill = (fields: readonly string[]) => {
      for (const field of fields) store.dispatch(setPeField({ field: field as never, value: "x" }));
    };
    for (const [field, dependents] of Object.entries(PE_DEPENDENT_FIELDS)) {
      fill(dependents!);
      store.dispatch(setPeField({ field: field as never, value: "changed" }));
      const d = draft(store) as unknown as Record<string, string>;
      expect(d[field]).toBe("changed");
      for (const dependent of dependents!) expect(d[dependent]).toBe("");
    }
  });

  it("clears exactly the prototype's dependents for each branching answer", () => {
    expect(PE_DEPENDENT_FIELDS).toEqual({
      nulNmd: ["nulAltStart", "nulAltStartFunction", "nulProteinImpact"],
      splAssessment: ["splNmd", "splProteinImpact", "splNoFrameshiftProteinImpact", "splLofMechanism", "splSpaAssessment"],
      splNmd: ["splProteinImpact", "splNoFrameshiftProteinImpact", "splLofMechanism", "splSpaAssessment"],
      misSplImpact: ["misSplSubpath", "misSplUpperProteinImpact", "misSplLowerProteinImpact", "misSplLofMechanism", "misSplAssay", "misSplSpaAssessment"],
      misSplSubpath: ["misSplUpperProteinImpact", "misSplLowerProteinImpact", "misSplLofMechanism", "misSplAssay"],
    });
  });

  it("keeps the lower-orange answer apart from upper-orange's, and clears both on a sub-path switch", () => {
    const store = openDemo();
    store.dispatch(setPeField({ field: "misSplImpact", value: "likely" }));
    store.dispatch(setPeField({ field: "misSplSubpath", value: "upper-orange" }));
    store.dispatch(setPeField({ field: "misSplUpperProteinImpact", value: ">50" }));
    store.dispatch(setPeField({ field: "misSplSubpath", value: "lower-orange" }));
    expect(draft(store)).toMatchObject({ misSplImpact: "likely", misSplSubpath: "lower-orange", misSplUpperProteinImpact: "", misSplLowerProteinImpact: "" });
  });

  it("sets per-code score / ND / NA choices", () => {
    const store = openDemo();
    store.dispatch(setPeCodeStatus({ field: "fxnAaStatus", status: "nd" }));
    store.dispatch(setPeCodeStatus({ field: "infStatus", status: "na" }));
    expect(draft(store)).toMatchObject({ fxnAaStatus: "nd", infStatus: "na", fxnStatus: "score" });
  });

  it("switches the missense predictor with the version and score given", () => {
    const store = openDemo();
    store.dispatch(setPeField({ field: "misAaScore", value: "0.9" }));
    store.dispatch(misAaPredictorChanged({ predictor: "AlphaMissense", version: "1.1.1", score: "0.0724" }));
    expect(draft(store)).toMatchObject({ misAaPredictor: "AlphaMissense", misAaPredictorVersion: "1.1.1", misAaScore: "0.0724" });
  });
});

describe("predictedEffect slice: variant type", () => {
  it("starts a fresh draft for a chosen type, prefilling REVEL for missense", () => {
    const store = openDemo();
    store.dispatch(setPeField({ field: "prdComment", value: "old" }));
    store.dispatch(variantTypeChosen({ variantType: "missense", revel: REVEL }));
    expect(draft(store)).toEqual({ ...emptyPeDraft(), variantType: "missense", misAaPredictor: "REVEL", misAaPredictorVersion: "2024.07.30", misAaScore: "0.368" });
    store.dispatch(variantTypeChosen({ variantType: "nonsense", revel: REVEL }));
    expect(draft(store)).toEqual({ ...emptyPeDraft(), variantType: "nonsense" });
  });

  it("prefills a blank REVEL version and score when LDH has none", () => {
    const store = openDemo();
    store.dispatch(variantTypeChosen({ variantType: "missense", revel: null }));
    expect(draft(store)).toMatchObject({ misAaPredictor: "REVEL", misAaPredictorVersion: "", misAaScore: "" });
  });

  it("holds a requested switch until it's confirmed or cancelled", () => {
    const store = openDemo();
    store.dispatch(variantTypeChosen({ variantType: "nonsense", revel: null }));
    store.dispatch(variantTypeSwitchRequested("canonical-splice"));
    expect(pe(store).pendingVariantType).toBe("canonical-splice");
    expect(draft(store).variantType).toBe("nonsense");
    store.dispatch(variantTypeSwitchCancelled());
    expect(pe(store).pendingVariantType).toBeNull();
  });

  it("a confirmed switch clears all three sections' inputs and saves, and is logged", () => {
    const store = openDemo();
    store.dispatch(variantTypeChosen({ variantType: "nonsense", revel: null }));
    store.dispatch(functionalEvidenceAdded(fxnEntry()));
    store.dispatch(informativeVariantAdded(infEntry()));
    for (const section of ["predicted-effect", "functional", "informative-variants", "population"] as const) {
      store.dispatch(setSavedSnapshot({ section, snapshot: "saved" }));
    }
    store.dispatch(variantTypeSwitchRequested("missense"));
    store.dispatch(variantTypeSwitchConfirmed({ from: "nonsense", to: "missense", revel: REVEL }));

    expect(draft(store)).toEqual({ ...emptyPeDraft(), variantType: "missense", misAaPredictorVersion: "2024.07.30", misAaScore: "0.368" });
    expect(pe(store).pendingVariantType).toBeNull();
    const status = store.getState().status;
    expect([status["predicted-effect"], status.functional, status["informative-variants"]].map((s) => s.savedSnapshot)).toEqual([null, null, null]);
    expect(status.population.savedSnapshot).toBe("saved");
    expect(logged(store)).toEqual([{ action: "Variant type changed", detail: "Nonsense → Missense (downstream data cleared)", codes: "" }]);
  });

  it("fills in a suggested type, marked unconfirmed, once per session, and logs it", () => {
    const store = openDemo();
    store.dispatch(setPeField({ field: "prdComment", value: "kept" }));
    store.dispatch(variantTypeSuggested({ variantType: "missense", terms: ["missense_variant"], transcriptId: "NM_000546.6", revel: REVEL }));
    expect(draft(store)).toMatchObject({ variantType: "missense", variantTypeAutoFilled: true, misAaScore: "0.368", prdComment: "kept" });
    expect(pe(store).variantTypeAutoFillDone).toBe(true);
    expect(logged(store)).toEqual([
      {
        action: "Variant type suggested",
        detail: "Missense from Ensembl VEP (missense_variant on NM_000546.6) — awaiting curator confirmation",
        codes: "",
      },
    ]);
  });

  it("confirming the suggestion clears the flag and logs the type", () => {
    const store = openDemo();
    store.dispatch(variantTypeSuggested({ variantType: "nonsense", terms: ["stop_gained"], transcriptId: "NM_1.1", revel: null }));
    store.dispatch(variantTypeConfirmed("nonsense"));
    expect(draft(store)).toMatchObject({ variantType: "nonsense", variantTypeAutoFilled: false });
    expect(logged(store).at(-1)).toEqual({ action: "Variant type confirmed", detail: "Nonsense", codes: "" });
  });

  it("Start Scoring on Predicted Effect starts over; on Population it doesn't touch the draft", () => {
    const store = openDemo();
    store.dispatch(variantTypeSuggested({ variantType: "missense", terms: ["missense_variant"], transcriptId: "NM_1.1", revel: null }));
    store.dispatch(variantTypeSwitchRequested("nonsense"));
    store.dispatch(startScoring("population"));
    expect(draft(store).variantType).toBe("missense");
    store.dispatch(startScoring("predicted-effect"));
    expect(pe(store)).toMatchObject({ draft: emptyPeDraft(), pendingVariantType: null, variantTypeAutoFillDone: false });
  });
});

describe("predictedEffect slice: Functional and Informative entries", () => {
  it("adds, edits in place and removes functional evidence; edits are logged", () => {
    const store = openDemo();
    store.dispatch(functionalEvidenceAdded(fxnEntry({ id: "a" })));
    store.dispatch(functionalEvidenceAdded(fxnEntry({ id: "b" })));
    store.dispatch(functionalEvidenceEdited({ entry: fxnEntry({ id: "a", source: "999" }), what: "Literature 999", codes: "NUL_FXN" }));
    expect(draft(store).functionalEvidence.map((e) => [e.id, e.source])).toEqual([
      ["a", "999"],
      ["b", "12345"],
    ]);
    store.dispatch(functionalEvidenceRemoved("a"));
    expect(draft(store).functionalEvidence.map((e) => e.id)).toEqual(["b"]);
    expect(logged(store)).toEqual([{ action: "Functional evidence edited", detail: "Literature 999", codes: "NUL_FXN" }]);
  });

  it("adds, edits in place and removes informative variants; edits are logged", () => {
    const store = openDemo();
    store.dispatch(informativeVariantAdded(infEntry({ id: "a" })));
    store.dispatch(informativeVariantAdded(infEntry({ id: "b", variantId: "CA456" })));
    store.dispatch(informativeVariantEdited({ entry: infEntry({ id: "b", variantId: "CA456", classification: "Benign" }), codes: "MIS_INF_" }));
    expect(draft(store).informativeVariants.map((v) => [v.id, v.classification])).toEqual([
      ["a", "Pathogenic"],
      ["b", "Benign"],
    ]);
    store.dispatch(informativeVariantRemoved("a"));
    expect(draft(store).informativeVariants.map((v) => v.id)).toEqual(["b"]);
    expect(logged(store)).toEqual([{ action: "Informative variant edited", detail: "CA456", codes: "MIS_INF_" }]);
  });
});

describe("predictedEffect slice: lookups", () => {
  it("records a transcript lookup, keeps data through a failed refetch, and logs success", () => {
    const store = openDemo();
    store.dispatch(transcriptsFetchStarted());
    expect(pe(store).transcripts.status).toBe("loading");
    store.dispatch(transcriptsFetchSucceeded({ result: DEMO_TRANSCRIPT_TABLES, fetchedAt: FETCHED_AT, genomicHgvs: "NC_000017.11:g.7676154G>C" }));
    expect(pe(store).transcripts).toEqual({ status: "success", data: DEMO_TRANSCRIPT_TABLES, error: "", fetchedAt: FETCHED_AT });
    store.dispatch(transcriptsFetchStarted());
    store.dispatch(transcriptsFetchFailed("VEP down"));
    expect(pe(store).transcripts).toEqual({ status: "error", data: DEMO_TRANSCRIPT_TABLES, error: "VEP down", fetchedAt: FETCHED_AT });
    expect(logged(store)).toEqual([{ action: "Transcript tables fetched via Ensembl VEP", detail: "NC_000017.11:g.7676154G>C", codes: "" }]);
  });

  it("titles the variant with the MANE Select RefSeq transcript once transcripts load", () => {
    const store = makeStore();
    store.dispatch(recordOpened({ ...DEMO_RESOLVED_VARIANT, communityStandardTitle: "" }));
    expect(selectVariantHgvs(store.getState())).toBe("NC_000017.11:g.7676154G>C");
    store.dispatch(transcriptsFetchSucceeded({ result: DEMO_TRANSCRIPT_TABLES, fetchedAt: FETCHED_AT, genomicHgvs: "x" }));
    expect(selectVariantHgvs(store.getState())).toBe("NM_000546.6(TP53):c.215C>G (p.Pro72Arg)");
  });

  it("records an LDH lookup and logs it, noting a backfilled ClinVar ID", () => {
    const store = openDemo();
    store.dispatch(ldhFetchStarted());
    store.dispatch(ldhFetchSucceeded({ result: DEMO_LDH_PREDICTORS, fetchedAt: FETCHED_AT, caid: "CA000072", backfilledClinvarId: null }));
    store.dispatch(ldhFetchSucceeded({ result: DEMO_LDH_PREDICTORS, fetchedAt: FETCHED_AT, caid: "CA000072", backfilledClinvarId: "12351" }));
    store.dispatch(ldhFetchFailed("LDH down"));
    expect(pe(store).ldh).toMatchObject({ status: "error", data: DEMO_LDH_PREDICTORS, error: "LDH down" });
    expect(logged(store).map((e) => e.detail)).toEqual([
      "CAID CA000072 (12 tools)",
      "CAID CA000072 (12 tools); also backfilled ClinVar Variation ID 12351 (Allele Registry hadn't provided one)",
    ]);
  });

  it("a fresh REVEL score replaces the missense score only while REVEL is the tool", () => {
    const fresher: LdhPredictorResult = { ...DEMO_LDH_PREDICTORS, predictors: { ...DEMO_LDH_PREDICTORS.predictors, REVEL: { ...REVEL, score: "0.5" } } };
    const succeed = (store: Store) =>
      store.dispatch(ldhFetchSucceeded({ result: fresher, fetchedAt: FETCHED_AT, caid: "CA000072", backfilledClinvarId: null }));

    const store = openDemo();
    succeed(store);
    expect(draft(store).misAaScore).toBe("");
    store.dispatch(variantTypeChosen({ variantType: "missense", revel: REVEL }));
    succeed(store);
    expect(draft(store).misAaScore).toBe("0.5");
    store.dispatch(misAaPredictorChanged({ predictor: "AlphaMissense", version: "1.1.1", score: "0.0724" }));
    succeed(store);
    expect(draft(store).misAaScore).toBe("0.0724");
  });

  it("records a ClinVar same-codon search, keeps data through a failed refetch, and logs success with the count", () => {
    const store = openDemo();
    store.dispatch(codonVariantsFetchStarted());
    expect(selectCodonVariantsLookup(store.getState()).status).toBe("loading");
    const search = { fetchedAt: FETCHED_AT, geneSymbol: "TP53", proteinChange: "p.Pro72Arg" };
    store.dispatch(codonVariantsFetchSucceeded({ ...search, result: DEMO_CLINVAR_CODON_VARIANTS }));
    expect(selectCodonVariantsLookup(store.getState())).toEqual({ status: "success", data: DEMO_CLINVAR_CODON_VARIANTS, error: "", fetchedAt: FETCHED_AT });
    store.dispatch(codonVariantsFetchSucceeded({ ...search, result: DEMO_CLINVAR_CODON_VARIANTS.slice(0, 1) }));
    store.dispatch(codonVariantsFetchSucceeded({ ...search, result: [] }));
    store.dispatch(codonVariantsFetchStarted());
    store.dispatch(codonVariantsFetchFailed("ClinVar down"));
    expect(selectCodonVariantsLookup(store.getState())).toEqual({ status: "error", data: [], error: "ClinVar down", fetchedAt: FETCHED_AT });
    expect(logged(store)).toEqual([
      { action: "ClinVar codon search fetched via NCBI E-utilities", detail: "TP53 p.Pro72Arg (17 other variants)", codes: "" },
      { action: "ClinVar codon search fetched via NCBI E-utilities", detail: "TP53 p.Pro72Arg (1 other variant)", codes: "" },
      { action: "ClinVar codon search fetched via NCBI E-utilities", detail: "TP53 p.Pro72Arg (0 other variants)", codes: "" },
    ]);
  });

  it("resets when another record opens", () => {
    const store = openDemo();
    store.dispatch(variantTypeChosen({ variantType: "missense", revel: REVEL }));
    store.dispatch(transcriptsFetchSucceeded({ result: DEMO_TRANSCRIPT_TABLES, fetchedAt: FETCHED_AT, genomicHgvs: "x" }));
    store.dispatch(codonVariantsFetchSucceeded({ result: DEMO_CLINVAR_CODON_VARIANTS, fetchedAt: FETCHED_AT, geneSymbol: "TP53", proteinChange: "p.Pro72Arg" }));
    store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
    expect(pe(store).draft).toEqual(emptyPeDraft());
    expect(pe(store).transcripts.status).toBe("idle");
    expect(pe(store).codonVariants.status).toBe("idle");
  });
});
