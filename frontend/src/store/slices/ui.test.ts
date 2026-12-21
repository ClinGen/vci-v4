import { describe, expect, it } from "vitest";
import { DEMO_RESOLVED_VARIANT } from "../../lib/demoData";
import { recordOpened } from "../actions";
import { makeStore, store as appStore } from "../index";
import { openRecord } from "../openRecord";
import { caseControlSaved, closeProbandForm, openCaseControlForm, openNewProbandForm } from "./clinical";
import {
  selectActiveTab,
  selectEvidenceFormShowing,
  selectPendingModeOfInheritance,
  selectSidebarCollapsed,
  selectVariantInfoCollapsed,
  setActiveTab,
  setPendingModeOfInheritance,
  setSidebarCollapsed,
  toggleVariantInfoCollapsed,
} from "./ui";

describe("ui slice", () => {
  it("starts on General Information with the sidebar open", () => {
    const store = makeStore();
    expect(selectActiveTab(store.getState())).toBe("general-information");
    expect(selectSidebarCollapsed(store.getState())).toBe(false);
    expect(selectEvidenceFormShowing(store.getState())).toBe(false);
    expect(selectVariantInfoCollapsed(store.getState())).toBe(false);
    expect(selectPendingModeOfInheritance(store.getState())).toBeNull();
  });

  it("switches tabs and collapses the sidebar", () => {
    const store = makeStore();
    store.dispatch(setActiveTab("summary"));
    store.dispatch(setSidebarCollapsed(true));
    expect(selectActiveTab(store.getState())).toBe("summary");
    expect(selectSidebarCollapsed(store.getState())).toBe(true);
  });

  it("collapses the sidebar while a Clinical form is open, and opens it when the form closes", () => {
    const store = makeStore();
    store.dispatch(setActiveTab("clinical"));
    store.dispatch(openNewProbandForm());
    expect(selectSidebarCollapsed(store.getState())).toBe(true);
    expect(selectEvidenceFormShowing(store.getState())).toBe(true);

    // The curator can show it again while the form stays open.
    store.dispatch(setSidebarCollapsed(false));
    expect(selectSidebarCollapsed(store.getState())).toBe(false);

    store.dispatch(closeProbandForm());
    expect(selectSidebarCollapsed(store.getState())).toBe(false);
    expect(selectEvidenceFormShowing(store.getState())).toBe(false);
  });

  it("follows the case-control form too, until it's saved", () => {
    const store = makeStore();
    store.dispatch(setActiveTab("clinical"));
    store.dispatch(openCaseControlForm());
    expect(selectSidebarCollapsed(store.getState())).toBe(true);
    store.dispatch(caseControlSaved({ curatedAtMs: 1, curatedBy: "", updated: false, label: "Study" }));
    expect(selectSidebarCollapsed(store.getState())).toBe(false);
    expect(selectEvidenceFormShowing(store.getState())).toBe(false);
  });

  it("opens the sidebar on other tabs and collapses it again back on Clinical", () => {
    const store = makeStore();
    store.dispatch(setActiveTab("clinical"));
    store.dispatch(openNewProbandForm());
    store.dispatch(setActiveTab("population"));
    expect(selectSidebarCollapsed(store.getState())).toBe(false);
    expect(selectEvidenceFormShowing(store.getState())).toBe(false);
    store.dispatch(setActiveTab("clinical"));
    expect(selectSidebarCollapsed(store.getState())).toBe(true);
  });

  it("leaves the sidebar alone when a form opens on another tab or the tab doesn't change state", () => {
    const store = makeStore();
    store.dispatch(openNewProbandForm());
    expect(selectSidebarCollapsed(store.getState())).toBe(false);
    store.dispatch(setSidebarCollapsed(true));
    store.dispatch(setActiveTab("summary"));
    expect(selectSidebarCollapsed(store.getState())).toBe(true);
  });

  it("toggles the Variant Information panel", () => {
    const store = makeStore();
    store.dispatch(toggleVariantInfoCollapsed());
    expect(selectVariantInfoCollapsed(store.getState())).toBe(true);
    store.dispatch(toggleVariantInfoCollapsed());
    expect(selectVariantInfoCollapsed(store.getState())).toBe(false);
  });

  it("returns to General Information when another record opens", () => {
    const store = makeStore();
    store.dispatch(setActiveTab("clinical"));
    store.dispatch(openNewProbandForm());
    store.dispatch(toggleVariantInfoCollapsed());
    store.dispatch(setPendingModeOfInheritance("Autosomal recessive inheritance (HP:0000007)"));
    store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
    expect(selectActiveTab(store.getState())).toBe("general-information");
    expect(selectSidebarCollapsed(store.getState())).toBe(false);
    expect(selectEvidenceFormShowing(store.getState())).toBe(false);
    expect(selectVariantInfoCollapsed(store.getState())).toBe(false);
    expect(selectPendingModeOfInheritance(store.getState())).toBeNull();
  });
});

describe("app store", () => {
  it("starts with no record open: the variant search opens one", () => {
    expect(appStore.getState().record.resolvedVariant).toBeNull();
    expect(appStore.getState().audit.entries).toEqual([]);
  });

  it("opening the demo variant loads its gnomAD, transcript, ClinVar same-codon, predictor and ClinVar data", () => {
    const store = makeStore();
    store.dispatch(openRecord(DEMO_RESOLVED_VARIANT));
    const state = store.getState();
    expect(state.record.resolvedVariant?.caid).toBe(DEMO_RESOLVED_VARIANT.caid);
    expect(state.population.gnomad.status).toBe("success");
    expect(state.predictedEffect.transcripts.status).toBe("success");
    expect(state.predictedEffect.ldh.status).toBe("success");
    expect(state.predictedEffect.codonVariants.status).toBe("success");
    expect(state.clinvar.status).toBe("success");
    expect(state.audit.entries.map((e) => e.action)).toEqual([
      "Record created",
      "Opened record",
      "gnomAD data fetched",
      "Transcript tables fetched via Ensembl VEP",
      "ClinVar codon search fetched via NCBI E-utilities",
      "In silico predictors fetched via ClinGen LDH",
      "ClinVar data fetched via NCBI E-utilities",
    ]);
  });
});
