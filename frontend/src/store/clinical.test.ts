import { describe, expect, it } from "vitest";
import { emptyClnCcsExtra } from "../lib/curationDocument";
import { DEMO_RESOLVED_VARIANT } from "../lib/demoData";
import { DEMO_LITERATURE_ONLY_ENTRIES } from "../lib/demoLiteratureEntries";
import { recordOpened } from "./actions";
import {
  moveLiteratureEntryToClinicalLocus,
  removeCaseControlFromClinicalLocus,
  removeProbandFromClinicalLocus,
  saveCaseControl,
  saveProband,
} from "./clinical";
import { makeStore } from "./index";
import { selectAuditEntries } from "./slices/audit";
import {
  closeProbandForm,
  openCaseControlForm,
  openNewProbandForm,
  openProbandForEdit,
  selectClinical,
  setCaseControlExtraField,
  setCaseControlField,
  setProbandScoringMode,
  updateProbandDraft,
} from "./slices/clinical";
import { setCriteriaDoc, setExonPresence, setModeOfInheritance } from "./slices/record";

const AD = "Autosomal dominant inheritance (HP:0000006)";
const AR = "Autosomal recessive inheritance (HP:0000007)";

function openDemo() {
  const store = makeStore();
  store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
  store.dispatch(setModeOfInheritance(AD));
  return store;
}

const clinical = (store: ReturnType<typeof openDemo>) => selectClinical(store.getState());

function loggedAfterOpening(store: ReturnType<typeof openDemo>) {
  return selectAuditEntries(store.getState())
    .slice(2)
    .map(({ action, detail, codes }) => ({ action, detail, codes }));
}

describe("saveProband", () => {
  it("stamps a new proband and logs it", () => {
    const store = openDemo();
    store.dispatch(setCriteriaDoc("ClinGen Cardiomyopathy Specifications v1"));
    store.dispatch(openNewProbandForm());
    store.dispatch(updateProbandDraft({ source: "PMID", label: "Case 1" }));
    store.dispatch(setProbandScoringMode("affected"));
    const before = Date.now();
    store.dispatch(saveProband());

    const [proband] = clinical(store).savedProbands;
    expect(proband.id).toMatch(/^proband-/);
    expect(proband).toMatchObject({ label: "Case 1", scoringMode: "affected", curatedBy: "VCI (Cardiomyopathy)", clnTableAtSave: "monoallelic" });
    expect(proband.curatedAtMs).toBeGreaterThanOrEqual(before);
    expect(clinical(store).showProbandForm).toBe(false);
    expect(loggedAfterOpening(store)).toEqual([{ action: "Proband saved", detail: "Case 1", codes: "" }]);
  });

  it("keeps the id and curation stamp on an edit, restamps the CLN_AFF table and logs an update", () => {
    const store = openDemo();
    store.dispatch(updateProbandDraft({ source: "PMID" }));
    store.dispatch(saveProband());
    const original = clinical(store).savedProbands[0];

    store.dispatch(setModeOfInheritance(AR));
    store.dispatch(openProbandForEdit(original));
    store.dispatch(updateProbandDraft({ label: "" }));
    store.dispatch(saveProband());
    const [edited] = clinical(store).savedProbands;
    expect(clinical(store).savedProbands).toHaveLength(1);
    expect(edited).toMatchObject({ id: original.id, curatedAtMs: original.curatedAtMs, clnTableAtSave: "biallelic" });
    expect(loggedAfterOpening(store).map((e) => [e.action, e.detail])).toEqual([
      ["Proband saved", "(unlabeled)"],
      ["Proband updated", "(unlabeled)"],
    ]);
  });

  it("leaves the CLN_AFF table unstamped when the inheritance doesn't select one", () => {
    const store = openDemo();
    store.dispatch(setModeOfInheritance("Other"));
    store.dispatch(saveProband());
    expect(clinical(store).savedProbands[0]).not.toHaveProperty("clnTableAtSave");
  });
});

describe("removeProbandFromClinicalLocus", () => {
  it("moves the proband to the Literature sources and logs it", () => {
    const store = openDemo();
    store.dispatch(updateProbandDraft({ source: "PMID", label: "Case 1" }));
    store.dispatch(saveProband());
    const { id } = clinical(store).savedProbands[0];
    store.dispatch(removeProbandFromClinicalLocus(id));
    store.dispatch(removeProbandFromClinicalLocus("missing"));
    expect(clinical(store).savedProbands).toEqual([]);
    expect(clinical(store).literatureOnlyEntries.at(-1)).toMatchObject({ id: `lit-${id}`, kind: "proband" });
    expect(loggedAfterOpening(store).at(-1)).toEqual({ action: "Removed proband from Clinical and Locus", detail: "Case 1", codes: "" });
  });

  it("from the proband form, closes the form and clears the edit", () => {
    const store = openDemo();
    store.dispatch(updateProbandDraft({ source: "PMID", label: "Case 1" }));
    store.dispatch(saveProband());
    const [proband] = clinical(store).savedProbands;
    store.dispatch(openProbandForEdit(proband));
    // What the form's "Remove from Clinical and Locus" dispatches.
    store.dispatch(removeProbandFromClinicalLocus(proband.id));
    store.dispatch(closeProbandForm());
    expect(clinical(store)).toMatchObject({ savedProbands: [], showProbandForm: false, editingProbandId: null });
    expect(clinical(store).probandDraft.label).toBe("");
  });
});

describe("case-control study", () => {
  it("is stamped on first save, then logged as updated", () => {
    const store = openDemo();
    store.dispatch(openCaseControlForm());
    store.dispatch(setCaseControlField({ field: "label", value: "HCM cohort" }));
    store.dispatch(saveCaseControl());
    const { curatedAtMs } = clinical(store).caseControl;
    expect(curatedAtMs).not.toBeNull();
    expect(clinical(store).caseControl.saved).toBe(true);

    store.dispatch(openCaseControlForm());
    store.dispatch(saveCaseControl());
    expect(clinical(store).caseControl.curatedAtMs).toBe(curatedAtMs);
    expect(loggedAfterOpening(store).map((e) => [e.action, e.detail])).toEqual([
      ["Case-control study saved", "HCM cohort"],
      ["Case-control study updated", "HCM cohort"],
    ]);
  });

  it("stamps the curation source on first save and keeps it if the criteria document changes", () => {
    const store = openDemo();
    store.dispatch(setCriteriaDoc("ClinGen Cardiomyopathy Specifications v1"));
    store.dispatch(openCaseControlForm());
    store.dispatch(setCaseControlField({ field: "label", value: "HCM cohort" }));
    store.dispatch(saveCaseControl());
    expect(clinical(store).caseControl.curatedBy).toBe("VCI (Cardiomyopathy)");
    expect(clinical(store).showCaseControlForm).toBe(false);

    store.dispatch(setCriteriaDoc(""));
    store.dispatch(openCaseControlForm());
    store.dispatch(saveCaseControl());
    expect(clinical(store).caseControl.curatedBy).toBe("VCI (Cardiomyopathy)");
  });

  it("moves to the Literature sources once saved, naming CLN_DNV when its de novo cases score", () => {
    const store = openDemo();
    store.dispatch(removeCaseControlFromClinicalLocus());
    expect(loggedAfterOpening(store)).toEqual([]);

    store.dispatch(setExonPresence({ value: "all", tabLabel: "Clinical and Locus" }));
    store.dispatch(setCaseControlField({ field: "label", value: "HCM cohort" }));
    store.dispatch(setCaseControlField({ field: "generalComment", value: "Cohort-level" }));
    store.dispatch(setCaseControlField({ field: "dnvPhenotypicSpecificity", value: "Specific for MDE" }));
    store.dispatch(setCaseControlField({ field: "dnvStatus", value: "Is de novo" }));
    store.dispatch(setCaseControlField({ field: "dnvParentalConfirmation", value: "Confirmed" }));
    store.dispatch(setCaseControlExtraField({ field: "dnvRegion", value: "coding" }));
    store.dispatch(saveCaseControl());
    store.dispatch(removeCaseControlFromClinicalLocus());

    expect(clinical(store).caseControl.saved).toBe(false);
    const entry = clinical(store).literatureOnlyEntries.at(-1);
    expect(entry).toMatchObject({ kind: "case-control", generalComment: "Cohort-level", data: { label: "HCM cohort", extra: { dnvRegion: "coding" } } });
    expect(entry?.data).not.toHaveProperty("saved");
    expect(entry?.data).not.toHaveProperty("generalComment");
    expect(loggedAfterOpening(store).at(-1)).toEqual({ action: "Removed case-control study from Clinical and Locus", detail: "", codes: "CLN_CCS, CLN_DNV" });
  });
});

describe("moveLiteratureEntryToClinicalLocus", () => {
  it("adds a proband entry to the saved probands with a new id, its comment and its CLN_AFF table", () => {
    const store = openDemo();
    store.dispatch(moveLiteratureEntryToClinicalLocus("demo-lit-1"));
    const [proband] = clinical(store).savedProbands;
    const source = DEMO_LITERATURE_ONLY_ENTRIES[0];
    expect(proband.id).toMatch(/^proband-/);
    expect(proband).toMatchObject({ label: "Family A, individual II-2", generalComment: source.generalComment, clnTableAtSave: "monoallelic" });
    expect(clinical(store).literatureOnlyEntries.map((e) => e.id)).not.toContain("demo-lit-1");
    expect(loggedAfterOpening(store)).toEqual([
      { action: "Moved literature evidence into Clinical and Locus", detail: "Family A, individual II-2", codes: "" },
    ]);
  });

  it("makes a case-control entry the record's saved study", () => {
    const store = openDemo();
    store.dispatch(moveLiteratureEntryToClinicalLocus("demo-lit-4"));
    expect(clinical(store).caseControl).toMatchObject({
      label: "Multi-centre HCM cohort vs. population controls",
      oddsRatio: "18.4",
      saved: true,
      extra: emptyClnCcsExtra(),
      generalComment: DEMO_LITERATURE_ONLY_ENTRIES[3].generalComment,
    });
  });

  it("ignores an unknown entry", () => {
    const store = openDemo();
    store.dispatch(moveLiteratureEntryToClinicalLocus("nope"));
    expect(loggedAfterOpening(store)).toEqual([]);
  });
});
