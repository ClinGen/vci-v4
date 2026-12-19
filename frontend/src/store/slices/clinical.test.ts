import { describe, expect, it } from "vitest";
import { emptyCaseControl, emptyProbandDraft, type ProbandRecord } from "../../lib/curationDocument";
import { DEMO_RESOLVED_VARIANT } from "../../lib/demoData";
import { DEMO_LITERATURE_ONLY_ENTRIES } from "../../lib/demoLiteratureEntries";
import { recordOpened } from "../actions";
import { makeStore } from "../index";
import {
  caseControlRemoved,
  caseControlSaved,
  closeCaseControlForm,
  closeProbandForm,
  discardProbandDraft,
  literatureEntryMoved,
  openCaseControlForm,
  openNewProbandForm,
  openProbandForEdit,
  probandRemoved,
  probandSaved,
  selectClinical,
  selectEvidenceOverrideStatus,
  setCaseControlExtraField,
  setCaseControlField,
  setClinicalCodeComment,
  setEvidenceOverrideStatus,
  setProbandScoringMode,
  updateProbandDraft,
  updateProbandDraftGroup,
} from "./clinical";

function openDemo() {
  const store = makeStore();
  store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
  return store;
}

const clinical = (store: ReturnType<typeof openDemo>) => selectClinical(store.getState());

function saved(id: string, label: string, extra: Partial<ProbandRecord> = {}): ProbandRecord {
  return { ...emptyProbandDraft(), id, label, source: "PMID", scoringMode: "affected", ...extra };
}

describe("clinical slice", () => {
  it("starts with no evidence, closed forms and the demo Literature sources", () => {
    const state = clinical(openDemo());
    expect(state.savedProbands).toEqual([]);
    expect(state.caseControl).toEqual(emptyCaseControl());
    expect(state.probandDraft).toEqual(emptyProbandDraft());
    expect(state.probandScoringMode).toBe("affected");
    expect(state.editingProbandId).toBeNull();
    expect(state.showProbandForm).toBe(false);
    expect(state.showCaseControlForm).toBe(false);
    expect(state.codeComments).toEqual({ CLN_UAF: "", CLN_ALT: "", CLN_AFF: "", CLN_DNV: "", LOC_PHE: "", LOC_SEG: "" });
    expect(state.evidenceOverrides).toEqual({});
    expect(state.literatureOnlyEntries.map((e) => e.id)).toEqual(DEMO_LITERATURE_ONLY_ENTRIES.map((e) => e.id));
  });

  it("edits the proband draft by field and by group", () => {
    const store = openDemo();
    store.dispatch(updateProbandDraft({ source: "PMID", label: "Case 1" }));
    store.dispatch(updateProbandDraftGroup("clnAff", "phenotypicSpecificity", "Specific for MDE"));
    store.dispatch(updateProbandDraftGroup("locSeg", "observations", [{ id: "o1", label: "II-1", optionValue: "", penetranceNearComplete: "", phaseEstablished: "", nonSegregationConfirmed: "" }]));
    store.dispatch(setProbandScoringMode("unaffected"));
    const { probandDraft, probandScoringMode } = clinical(store);
    expect(probandDraft).toMatchObject({ source: "PMID", label: "Case 1", clnAff: { phenotypicSpecificity: "Specific for MDE", testingRelevance: "" } });
    expect(probandDraft.locSeg.observations).toHaveLength(1);
    expect(probandScoringMode).toBe("unaffected");
  });

  it("keeps a new draft when the form closes, until it's discarded", () => {
    const store = openDemo();
    store.dispatch(openNewProbandForm());
    store.dispatch(updateProbandDraft({ source: "PMID" }));
    store.dispatch(setProbandScoringMode("alternative"));
    store.dispatch(closeProbandForm());
    expect(clinical(store).showProbandForm).toBe(false);
    expect(clinical(store).probandDraft.source).toBe("PMID");

    store.dispatch(openNewProbandForm());
    expect(clinical(store).probandDraft.source).toBe("PMID");
    store.dispatch(closeProbandForm());
    store.dispatch(discardProbandDraft());
    expect(clinical(store).probandDraft).toEqual(emptyProbandDraft());
    expect(clinical(store).probandScoringMode).toBe("affected");
  });

  it("loads a saved proband for editing and drops the edit on close", () => {
    const store = openDemo();
    const proband = saved("p1", "Case 1", { scoringMode: "unaffected" });
    store.dispatch(probandSaved({ proband, updated: false }));
    store.dispatch(openProbandForEdit(proband));
    expect(clinical(store)).toMatchObject({ editingProbandId: "p1", showProbandForm: true, probandScoringMode: "unaffected" });
    expect(clinical(store).probandDraft.label).toBe("Case 1");

    store.dispatch(updateProbandDraft({ label: "Changed" }));
    store.dispatch(closeProbandForm());
    expect(clinical(store)).toMatchObject({ editingProbandId: null, showProbandForm: false, probandScoringMode: "affected" });
    expect(clinical(store).probandDraft).toEqual(emptyProbandDraft());
    expect(clinical(store).savedProbands[0].label).toBe("Case 1");
  });

  it("adds a new proband, or replaces the one being edited, and resets the form", () => {
    const store = openDemo();
    store.dispatch(openNewProbandForm());
    store.dispatch(updateProbandDraft({ source: "PMID" }));
    store.dispatch(probandSaved({ proband: saved("p1", "Case 1"), updated: false }));
    store.dispatch(probandSaved({ proband: saved("p2", "Case 2"), updated: false }));
    expect(clinical(store)).toMatchObject({ showProbandForm: false, editingProbandId: null });
    expect(clinical(store).probandDraft).toEqual(emptyProbandDraft());

    store.dispatch(openProbandForEdit(clinical(store).savedProbands[0]));
    store.dispatch(probandSaved({ proband: saved("p1", "Case 1 (revised)"), updated: true }));
    expect(clinical(store).savedProbands.map((p) => p.label)).toEqual(["Case 1 (revised)", "Case 2"]);
    expect(clinical(store).editingProbandId).toBeNull();
  });

  it("moves a removed proband to the Literature sources", () => {
    const store = openDemo();
    const proband = saved("p1", "Case 1", { generalComment: "Index case" });
    store.dispatch(probandSaved({ proband, updated: false }));
    store.dispatch(probandRemoved(proband));
    expect(clinical(store).savedProbands).toEqual([]);
    expect(clinical(store).literatureOnlyEntries.at(-1)).toEqual({
      id: "lit-p1",
      kind: "proband",
      source: "PMID",
      generalComment: "Index case",
      data: proband,
    });
    // Nothing to remove a second time.
    store.dispatch(probandRemoved(proband));
    expect(clinical(store).literatureOnlyEntries).toHaveLength(DEMO_LITERATURE_ONLY_ENTRIES.length + 1);
  });

  it("edits the case-control study in place and keeps it when the form closes", () => {
    const store = openDemo();
    store.dispatch(openCaseControlForm());
    store.dispatch(setCaseControlField({ field: "oddsRatio", value: "18.4" }));
    store.dispatch(setCaseControlField({ field: "generalComment", value: "Cohort" }));
    store.dispatch(setCaseControlExtraField({ field: "dnvRegion", value: "coding" }));
    store.dispatch(closeCaseControlForm());
    expect(clinical(store).showCaseControlForm).toBe(false);
    expect(clinical(store).caseControl).toMatchObject({ oddsRatio: "18.4", generalComment: "Cohort", extra: { dnvRegion: "coding", scoringMode: "auto" }, saved: false });

    store.dispatch(openCaseControlForm());
    store.dispatch(caseControlSaved({ curatedAtMs: 5, curatedBy: "VCI", updated: false, label: "" }));
    expect(clinical(store).caseControl).toMatchObject({ curatedAtMs: 5, curatedBy: "VCI", saved: true });
    expect(clinical(store).showCaseControlForm).toBe(false);
  });

  it("clears the study when it moves to the Literature sources", () => {
    const store = openDemo();
    store.dispatch(setCaseControlField({ field: "label", value: "Cohort study" }));
    store.dispatch(caseControlSaved({ curatedAtMs: 5, curatedBy: "", updated: false, label: "Cohort study" }));
    store.dispatch(openCaseControlForm());
    const entry = { id: "lit-clnccs-1", kind: "case-control" as const, source: "", generalComment: "", data: { ...emptyCaseControl(), label: "Cohort study" } };
    store.dispatch(caseControlRemoved({ entry, codes: "CLN_CCS" }));
    expect(clinical(store).caseControl).toEqual(emptyCaseControl());
    expect(clinical(store).showCaseControlForm).toBe(false);
    expect(clinical(store).literatureOnlyEntries.at(-1)).toEqual(entry);
  });

  it("opens one form at a time", () => {
    const store = openDemo();
    const proband = saved("p1", "Case 1");
    store.dispatch(probandSaved({ proband, updated: false }));
    store.dispatch(openProbandForEdit(proband));
    store.dispatch(openCaseControlForm());
    expect(clinical(store)).toMatchObject({ showProbandForm: false, showCaseControlForm: true, editingProbandId: null });
    expect(clinical(store).probandDraft).toEqual(emptyProbandDraft());
    store.dispatch(openNewProbandForm());
    expect(clinical(store)).toMatchObject({ showProbandForm: true, showCaseControlForm: false });
  });

  it("moves a Literature entry into the saved probands or the study", () => {
    const store = openDemo();
    const proband = saved("p9", "Family A");
    store.dispatch(literatureEntryMoved({ entryId: "demo-lit-1", label: "Family A", proband }));
    expect(clinical(store).savedProbands).toEqual([proband]);
    expect(clinical(store).literatureOnlyEntries.map((e) => e.id)).toEqual(["demo-lit-2", "demo-lit-3", "demo-lit-4"]);

    const caseControl = { ...emptyCaseControl(), label: "HCM cohort", saved: true };
    store.dispatch(literatureEntryMoved({ entryId: "demo-lit-4", label: "HCM cohort", caseControl }));
    expect(clinical(store).caseControl).toEqual(caseControl);

    // An entry that's already gone changes nothing.
    store.dispatch(literatureEntryMoved({ entryId: "demo-lit-1", label: "Family A", proband }));
    expect(clinical(store).savedProbands).toHaveLength(1);
  });

  it("keeps the curator's ND/NA choices and Summary comments", () => {
    const store = openDemo();
    expect(selectEvidenceOverrideStatus(store.getState(), "CLN_AFF")).toBe("score");
    store.dispatch(setEvidenceOverrideStatus({ code: "CLN_AFF", status: "nd" }));
    store.dispatch(setClinicalCodeComment({ code: "LOC_SEG", value: "Two families" }));
    expect(selectEvidenceOverrideStatus(store.getState(), "CLN_AFF")).toBe("nd");
    expect(clinical(store).codeComments.LOC_SEG).toBe("Two families");
  });

  it("resets when another record opens", () => {
    const store = openDemo();
    store.dispatch(probandSaved({ proband: saved("p1", "Case 1"), updated: false }));
    store.dispatch(openCaseControlForm());
    store.dispatch(setClinicalCodeComment({ code: "CLN_AFF", value: "x" }));
    store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
    expect(clinical(store)).toEqual(clinical(openDemo()));
  });
});
