import { describe, expect, it } from "vitest";
import { emptyProbandDraft, type ProbandRecord } from "../../lib/curationDocument";
import { DEMO_RESOLVED_VARIANT } from "../../lib/demoData";
import { recordOpened } from "../actions";
import { makeStore } from "../index";
import {
  caseControlSaved,
  openCaseControlForm,
  openNewProbandForm,
  openProbandForEdit,
  probandDraftGroupUpdated,
  probandSaved,
  setCaseControlExtraField,
  setCaseControlField,
  setClinicalCodeComment,
  setEvidenceOverrideStatus,
  setProbandScoringMode,
  updateProbandDraft,
} from "../slices/clinical";
import { setPopFrqField } from "../slices/population";
import { setExonPresence, setModeOfInheritance, type ExonPresence } from "../slices/record";
import {
  selectCaseControlDnvNeedsRate,
  selectCaseControlSaveBlocker,
  selectClinicalAuditCodes,
  selectClinicalAutoUnmarkDeps,
  selectClinicalCommentableCodes,
  selectClinicalForcedNAReasons,
  selectClinicalLiveScores,
  selectClinicalScores,
  selectClinicalSectionScore,
  selectClinicalSnapshot,
  selectProbandFormContext,
  selectProbandSaveBlocker,
  selectSavedProbands,
} from "./clinical";

const AD = "Autosomal dominant inheritance (HP:0000006)";
const AR = "Autosomal recessive inheritance (HP:0000007)";
const MITO = "Mitochondrial inheritance (HP:0001427)";

// A clean affected observation: Table 1 gives +1.0 for a phenotype
// specific for the MDE, +0.5 for one consistent with it.
function affected(id: string, phenotypicSpecificity: string, extra: Partial<ProbandRecord> = {}): ProbandRecord {
  const base = emptyProbandDraft();
  return {
    ...base,
    id,
    label: id,
    source: "PMID",
    scoringMode: "affected",
    zygosity: "Heterozygous",
    clnAff: {
      ...base.clnAff,
      phenotypicSpecificity,
      testingRelevance: "All relevant genes for MDE were tested",
      nonGeneticEtiology: "Unlikely",
      variantsOfInterest: "No additional variants of interest identified",
    },
    clnDnv: { ...base.clnDnv, deNovoStatus: "Not de novo" },
    clnTableAtSave: "monoallelic",
    ...extra,
  };
}

const unaffected = (id: string): ProbandRecord => ({
  ...emptyProbandDraft(),
  id,
  scoringMode: "unaffected",
  clnUaf: { phenotypicPenetrance: "Age-matched penetrance of MDE is near 100%", secondVariantCategory: "", withinPenetranceAgeRange: "yes" },
});

const alternative = (id: string): ProbandRecord => ({
  ...emptyProbandDraft(),
  id,
  scoringMode: "alternative",
  clnAlt: { secondVariantGeneRelationship: "different-gene", severityCategory: "not-more-severe" },
});

function openDemo({ moi = AD, exon = "all" as ExonPresence } = {}) {
  const store = makeStore();
  store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
  store.dispatch(setModeOfInheritance(moi));
  if (exon) store.dispatch(setExonPresence({ value: exon, tabLabel: "Clinical and Locus" }));
  return store;
}

function save(store: ReturnType<typeof openDemo>, ...probands: ProbandRecord[]) {
  for (const proband of probands) store.dispatch(probandSaved({ proband, updated: false }));
}

// A case-control study with OR 18.4 and a CI excluding 1.0 (CLN_CCS +4.0).
function fillStudy(store: ReturnType<typeof openDemo>) {
  store.dispatch(setCaseControlField({ field: "label", value: "HCM cohort" }));
  store.dispatch(setCaseControlField({ field: "caseCount", value: "7" }));
  store.dispatch(setCaseControlField({ field: "cohortSize", value: "2412" }));
  store.dispatch(setCaseControlField({ field: "oddsRatio", value: "18.4" }));
  store.dispatch(setCaseControlField({ field: "ciExcludes1", value: "yes" }));
}

const saveStudy = (store: ReturnType<typeof openDemo>) =>
  store.dispatch(caseControlSaved({ curatedAtMs: 1, curatedBy: "", updated: false, label: "HCM cohort" }));

describe("clinical scores", () => {
  it("are empty with no evidence", () => {
    const store = openDemo();
    const scores = selectClinicalScores(store.getState());
    expect(Object.values(scores.raw).every((v) => v === null)).toBe(true);
    expect(scores).toMatchObject({ caseControlObservation: null, hasCaseControlData: false, clnUsesExonPresence: false, clnAffIsCapped: false });
    expect(selectClinicalSectionScore(store.getState())).toBeNull();
    expect(selectSavedProbands(store.getState())).toEqual([]);
  });

  it("aggregate saved probands and sum the section's CLN figure", () => {
    const store = openDemo();
    save(store, affected("p1", "Specific for MDE", { locPhe: { vbcEligible: "yes", diagnosticYield: "68–81%" } }), affected("p2", "Consistent with MDE"));
    const { raw, clnUsesExonPresence } = selectClinicalScores(store.getState());
    expect(raw).toMatchObject({ CLN_AFF: 1.5, CLN_DNV: 0, LOC_PHE: 3, LOC_SEG: null, LOC: 3, CLN_CCS: null, CLN_UAF: null, CLN_ALT: null });
    expect(clnUsesExonPresence).toBe(true);
    expect(selectClinicalSectionScore(store.getState())).toEqual({ code: "CLN", value: 4.5 });
  });

  it("scale CLN_AFF by the exon answer and leave it unscored until answered", () => {
    const most = openDemo({ exon: "most" });
    save(most, affected("p1", "Specific for MDE"), affected("p2", "Consistent with MDE"));
    expect(selectClinicalScores(most.getState()).raw.CLN_AFF).toBe(0.75);

    const unanswered = openDemo({ exon: "" });
    save(unanswered, affected("p1", "Specific for MDE"));
    expect(selectClinicalScores(unanswered.getState()).raw.CLN_AFF).toBeNull();
  });

  it("note when the +10.0 practical cap holds CLN_AFF down", () => {
    const store = openDemo();
    save(store, affected("p1", "Specific for MDE", { multipleProbandsEnabled: true, numberOfProbands: "12" }));
    expect(selectClinicalScores(store.getState())).toMatchObject({ clnAffIsCapped: true, raw: { CLN_AFF: 10 } });
  });

  it("count unaffected and alternative-cause observations", () => {
    const store = openDemo();
    save(store, unaffected("u1"), alternative("a1"));
    expect(selectClinicalScores(store.getState()).raw).toMatchObject({ CLN_UAF: -4, CLN_ALT: -0.5 });
    expect(selectClinicalSectionScore(store.getState())).toEqual({ code: "CLN", value: -4.5 });
  });
});

describe("what counts toward the section", () => {
  it("drops a code the curator marked ND or NA, except from combined LOC as in the prototype", () => {
    const store = openDemo();
    save(store, affected("p1", "Specific for MDE", { locPhe: { vbcEligible: "yes", diagnosticYield: "68–81%" } }), affected("p2", "Consistent with MDE"));
    store.dispatch(setEvidenceOverrideStatus({ code: "CLN_AFF", status: "nd" }));
    expect(selectClinicalLiveScores(store.getState()).CLN_AFF).toBeNull();
    expect(selectClinicalScores(store.getState()).raw.CLN_AFF).toBe(1.5);
    expect(selectClinicalSectionScore(store.getState())).toEqual({ code: "CLN", value: 3 });

    store.dispatch(setEvidenceOverrideStatus({ code: "CLN_AFF", status: "score" }));
    store.dispatch(setEvidenceOverrideStatus({ code: "LOC_PHE", status: "na" }));
    expect(selectClinicalLiveScores(store.getState())).toMatchObject({ LOC_PHE: null, LOC: 3 });
    expect(selectClinicalSectionScore(store.getState())).toEqual({ code: "CLN", value: 4.5 });
  });

  it("drops codes forced NA by inheritance, with their reasons", () => {
    const ar = openDemo({ moi: AR });
    save(ar, alternative("a1"));
    expect(selectClinicalForcedNAReasons(ar.getState()).CLN_ALT).toContain("autosomal recessive");
    expect(selectClinicalScores(ar.getState()).raw.CLN_ALT).toBe(-0.5);
    expect(selectClinicalLiveScores(ar.getState()).CLN_ALT).toBeNull();
    expect(selectClinicalSectionScore(ar.getState())).toBeNull();

    const mito = openDemo({ moi: MITO });
    expect(selectClinicalForcedNAReasons(mito.getState())).toMatchObject({ CLN_DNV: expect.stringContaining("mitochondrial"), CLN_ALT: "" });
  });

  it("drops affected and de novo evidence when POP_FRQ suppresses it", () => {
    const store = openDemo();
    save(store, affected("p1", "Specific for MDE"));
    store.dispatch(setPopFrqField({ field: "daft", value: "0.001" }));
    store.dispatch(setPopFrqField({ field: "vbcFaf", value: "0.02" }));
    const reasons = selectClinicalForcedNAReasons(store.getState());
    expect(reasons.CLN_AFF).toMatch(/^POP_FRQ is -6.0/);
    expect(reasons.CLN_UAF).toBe("");
    expect(selectClinicalSectionScore(store.getState())).toBeNull();
  });
});

describe("the case-control study", () => {
  it("counts only once saved", () => {
    const store = openDemo();
    save(store, affected("p1", "Specific for MDE"));
    fillStudy(store);
    let scores = selectClinicalScores(store.getState());
    expect(scores).toMatchObject({ clnCcsValue: 4, clnCcsIsEligible: true, caseControlObservation: null, hasCaseControlData: false });
    expect(scores.raw.CLN_CCS).toBeNull();
    expect(selectClinicalSectionScore(store.getState())).toEqual({ code: "CLN", value: 1 });

    saveStudy(store);
    scores = selectClinicalScores(store.getState());
    expect(scores.caseControlObservation).toMatchObject({ label: "HCM cohort", caseCount: "7", cohortSize: "2412", scores: { CLN_CCS: 4, CLN_DNV: null } });
    expect(scores.caseControlObservation?.reasoning.CLN_CCS).toEqual(["Odds ratio 18.4, 95% CI excludes 1.0."]);
    expect(scores).toMatchObject({ hasCaseControlData: true, raw: { CLN_CCS: 4 } });
  });

  it("with positive points replaces individual case counting (CLN_DNV still counts)", () => {
    const store = openDemo();
    save(store, affected("p1", "Specific for MDE"), unaffected("u1"));
    fillStudy(store);
    saveStudy(store);
    // CLN_CCS +4.0 in place of CLN_AFF + CLN_UAF; CLN_DNV 0.0.
    expect(selectClinicalSectionScore(store.getState())).toEqual({ code: "CLN", value: 4 });

    store.dispatch(setCaseControlField({ field: "ciExcludes1", value: "no" }));
    // 0.0 isn't positive: proband counting applies again (1.0 − 4.0).
    expect(selectClinicalScores(store.getState()).hasCaseControlData).toBe(false);
    expect(selectClinicalSectionScore(store.getState())).toEqual({ code: "CLN", value: -3 });
  });

  it("asks the exon question once its cohort de novo status is de novo", () => {
    const store = openDemo({ exon: "" });
    store.dispatch(setCaseControlField({ field: "dnvStatus", value: "Is de novo" }));
    expect(selectClinicalScores(store.getState()).clnUsesExonPresence).toBe(false);
    saveStudy(store);
    expect(selectClinicalScores(store.getState()).clnUsesExonPresence).toBe(true);
  });
});

describe("audit codes and comment gating", () => {
  it("name the independently scored codes with data", () => {
    const store = openDemo();
    save(store, affected("p1", "Specific for MDE"));
    expect(selectClinicalAuditCodes(store.getState())).toBe("");
    save(store, unaffected("u1"), alternative("a1"));
    fillStudy(store);
    expect(selectClinicalAuditCodes(store.getState())).toBe("CLN_UAF, CLN_ALT");
    store.dispatch(setCaseControlField({ field: "dnvPhenotypicSpecificity", value: "Specific for MDE" }));
    store.dispatch(setCaseControlField({ field: "dnvStatus", value: "Not de novo" }));
    saveStudy(store);
    expect(selectClinicalAuditCodes(store.getState())).toBe("CLN_UAF, CLN_ALT, CLN_CCS, CLN_DNV");
  });

  it("offer a Summary comment only for codes with evidence", () => {
    const store = openDemo();
    expect(Object.values(selectClinicalCommentableCodes(store.getState())).some(Boolean)).toBe(false);
    save(store, affected("p1", "Specific for MDE"), unaffected("u1"));
    expect(selectClinicalCommentableCodes(store.getState())).toEqual({
      CLN_UAF: true,
      CLN_ALT: false,
      CLN_AFF: true,
      CLN_DNV: true,
      LOC_PHE: false,
      LOC_SEG: false,
    });
  });
});

describe("change tracking", () => {
  it("snapshots saved evidence, comments and choices, not the draft or an unsaved study", () => {
    const store = openDemo({ exon: "" });
    const empty = selectClinicalSnapshot(store.getState());
    store.dispatch(updateProbandDraft({ label: "draft" }));
    fillStudy(store);
    // The exon answer isn't used yet.
    store.dispatch(setExonPresence({ value: "most", tabLabel: "Predicted Effect" }));
    expect(selectClinicalSnapshot(store.getState())).toBe(empty);

    save(store, affected("p1", "Specific for MDE"));
    const withProband = selectClinicalSnapshot(store.getState());
    expect(withProband).not.toBe(empty);
    store.dispatch(setExonPresence({ value: "all", tabLabel: "Clinical and Locus" }));
    expect(selectClinicalSnapshot(store.getState())).not.toBe(withProband);

    const before = selectClinicalSnapshot(store.getState());
    store.dispatch(setClinicalCodeComment({ code: "CLN_AFF", value: "One case" }));
    expect(selectClinicalSnapshot(store.getState())).not.toBe(before);
    saveStudy(store);
    expect(selectClinicalSnapshot(store.getState())).toContain("HCM cohort");
  });

  it("lists the values that reopen a completed tab, memoized", () => {
    const store = openDemo();
    const first = selectClinicalAutoUnmarkDeps(store.getState());
    expect(selectClinicalAutoUnmarkDeps(store.getState())).toBe(first);
    store.dispatch(updateProbandDraft({ label: "draft" }));
    expect(selectClinicalAutoUnmarkDeps(store.getState())).toBe(first);
    store.dispatch(setClinicalCodeComment({ code: "LOC_SEG", value: "x" }));
    expect(selectClinicalAutoUnmarkDeps(store.getState())).not.toEqual(first);
  });
});

describe("the proband form", () => {
  const withYield = (id: string, diagnosticYield: string) =>
    affected(id, "Specific for MDE", { locPhe: { vbcEligible: "yes", diagnosticYield } });

  it("shows what every other saved proband already scores", () => {
    const store = openDemo();
    store.dispatch(openNewProbandForm());
    expect(selectProbandFormContext(store.getState())).toEqual({ otherCount: 0, otherClnAff: null, otherLocPhe: null, locPheWithDraft: null });

    save(store, withYield("p1", "51–67%"), affected("p2", "Consistent with MDE"), unaffected("p3"));
    expect(selectProbandFormContext(store.getState())).toMatchObject({ otherCount: 3, otherClnAff: 1.5, otherLocPhe: 2 });
  });

  it("leaves the proband being edited out of the others", () => {
    const store = openDemo();
    const p1 = withYield("p1", "≥82%");
    save(store, p1, affected("p2", "Consistent with MDE"));
    store.dispatch(openProbandForEdit(p1));
    expect(selectProbandFormContext(store.getState())).toEqual({ otherCount: 1, otherClnAff: 0.5, otherLocPhe: null, locPheWithDraft: 4 });
  });

  it("counts a new draft's LOC_PHE with the observation type the form is set to", () => {
    const store = openDemo();
    store.dispatch(openNewProbandForm());
    store.dispatch(probandDraftGroupUpdated({ group: "locPhe", field: "vbcEligible", value: "yes" }));
    store.dispatch(probandDraftGroupUpdated({ group: "locPhe", field: "diagnosticYield", value: "≥82%" }));
    expect(selectProbandFormContext(store.getState()).locPheWithDraft).toBe(4);
    store.dispatch(setProbandScoringMode("unaffected"));
    expect(selectProbandFormContext(store.getState()).locPheWithDraft).toBeNull();
  });

  it("names what blocks Save and where to find it, in order", () => {
    const store = openDemo();
    store.dispatch(openNewProbandForm());
    const blocker = () => selectProbandSaveBlocker(store.getState());
    expect(blocker()).toEqual({ reason: "Select a Source before saving.", targetId: "pf-source" });
    store.dispatch(updateProbandDraft({ source: "Clinical Lab" }));
    expect(blocker()).toEqual({ reason: "Enter a Label before saving.", targetId: "pf-label" });
    store.dispatch(updateProbandDraft({ label: "   " }));
    expect(blocker().targetId).toBe("pf-label");
    store.dispatch(updateProbandDraft({ label: "Case 1" }));
    expect(blocker()).toEqual({ reason: "Finish the source details before saving.", targetId: "section-source" });
    store.dispatch(probandDraftGroupUpdated({ group: "sourceDetail", field: "labName", value: "GeneDx" }));
    expect(blocker()).toEqual({ reason: "", targetId: null });
  });
});

describe("case-control form", () => {
  it("names what blocks Save and where to find it, in order", () => {
    const store = openDemo();
    store.dispatch(openCaseControlForm());
    const blocker = () => selectCaseControlSaveBlocker(store.getState());
    expect(blocker()).toEqual({ reason: "Select a Source before saving.", targetId: "cc-source" });
    store.dispatch(setCaseControlField({ field: "source", value: "PMID" }));
    expect(blocker()).toEqual({ reason: "Enter a Label before saving.", targetId: "cc-label" });
    store.dispatch(setCaseControlField({ field: "label", value: "  " }));
    expect(blocker().targetId).toBe("cc-label");
    store.dispatch(setCaseControlField({ field: "label", value: "HCM cohort" }));
    expect(blocker()).toEqual({ reason: "Finish the source details before saving.", targetId: "section-source" });
    store.dispatch(setCaseControlField({ field: "sourcePmid", value: "30311390" }));
    expect(blocker()).toEqual({ reason: "", targetId: null });
  });

  it("checks the detail field that matches the source", () => {
    const store = openDemo();
    store.dispatch(setCaseControlField({ field: "source", value: "Clinical Lab" }));
    store.dispatch(setCaseControlField({ field: "label", value: "Lab cohort" }));
    store.dispatch(setCaseControlField({ field: "sourcePmid", value: "30311390" }));
    expect(selectCaseControlSaveBlocker(store.getState()).targetId).toBe("section-source");
    store.dispatch(setCaseControlField({ field: "sourceLabName", value: "GeneDx" }));
    expect(selectCaseControlSaveBlocker(store.getState()).reason).toBe("");
  });

  it("asks the de novo rate only for unconfirmed parentage in a coding region, and not under autosomal recessive", () => {
    const store = openDemo();
    const needsRate = () => selectCaseControlDnvNeedsRate(store.getState());
    store.dispatch(setCaseControlField({ field: "dnvStatus", value: "Is de novo" }));
    store.dispatch(setCaseControlField({ field: "dnvParentalConfirmation", value: "Not confirmed" }));
    expect(needsRate()).toBe(false);
    store.dispatch(setCaseControlExtraField({ field: "dnvRegion", value: "coding" }));
    expect(needsRate()).toBe(true);
    store.dispatch(setCaseControlField({ field: "dnvParentalConfirmation", value: "Confirmed" }));
    expect(needsRate()).toBe(false);
    store.dispatch(setCaseControlField({ field: "dnvParentalConfirmation", value: "Not confirmed" }));
    store.dispatch(setCaseControlField({ field: "dnvStatus", value: "Unknown" }));
    expect(needsRate()).toBe(false);
    store.dispatch(setCaseControlField({ field: "dnvStatus", value: "Is de novo" }));
    store.dispatch(setModeOfInheritance(AR));
    expect(needsRate()).toBe(false);
    // The prototype asks it under mitochondrial inheritance too, where the
    // form already says CLN_DNV is Not Applicable.
    store.dispatch(setModeOfInheritance(MITO));
    expect(needsRate()).toBe(true);
  });
});
