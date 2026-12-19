import { describe, expect, it } from "vitest";
import { DEMO_RESOLVED_VARIANT } from "../../lib/demoData";
import { recordOpened } from "../actions";
import { makeStore } from "../index";
import { SECTION_KEYS } from "../sections";
import {
  autoReopen,
  dismissAutoReopened,
  markComplete,
  publishSectionScore,
  selectAnySectionComplete,
  selectAutoReopened,
  selectEverSaved,
  selectPublishedScore,
  selectScoringActive,
  selectSectionComplete,
  selectSectionStatus,
  setSavedSnapshot,
  startScoring,
  unmarkComplete,
} from "./status";

function openDemo() {
  const store = makeStore();
  store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
  return store;
}

describe("status slice", () => {
  it("starts every section unsaved, incomplete and unscored", () => {
    const state = openDemo().getState();
    for (const section of SECTION_KEYS) {
      expect(selectSectionStatus(state, section)).toEqual({
        savedSnapshot: null,
        scoringActive: false,
        complete: false,
        autoReopened: false,
        publishedScore: null,
      });
    }
    expect(selectAnySectionComplete(state)).toBe(false);
  });

  it("stores and clears a saved snapshot", () => {
    const store = openDemo();
    store.dispatch(setSavedSnapshot({ section: "population", snapshot: '{"a":1}' }));
    expect(selectEverSaved(store.getState(), "population")).toBe(true);
    expect(selectEverSaved(store.getState(), "clinical")).toBe(false);
    store.dispatch(setSavedSnapshot({ section: "population", snapshot: null }));
    expect(selectEverSaved(store.getState(), "population")).toBe(false);
  });

  it("starts Population scoring and forgets its earlier save", () => {
    const store = openDemo();
    store.dispatch(setSavedSnapshot({ section: "population", snapshot: "x" }));
    store.dispatch(setSavedSnapshot({ section: "functional", snapshot: "y" }));
    store.dispatch(startScoring("population"));
    expect(selectScoringActive(store.getState(), "population")).toBe(true);
    expect(selectScoringActive(store.getState(), "predicted-effect")).toBe(false);
    expect(selectEverSaved(store.getState(), "population")).toBe(false);
    expect(selectEverSaved(store.getState(), "functional")).toBe(true);
  });

  it("starts Predicted Effect scoring and forgets Functional's and Informative's saves too", () => {
    const store = openDemo();
    for (const section of ["predicted-effect", "functional", "informative-variants", "population"] as const) {
      store.dispatch(setSavedSnapshot({ section, snapshot: "x" }));
    }
    store.dispatch(startScoring("predicted-effect"));
    expect(selectScoringActive(store.getState(), "predicted-effect")).toBe(true);
    expect(selectEverSaved(store.getState(), "predicted-effect")).toBe(false);
    expect(selectEverSaved(store.getState(), "functional")).toBe(false);
    expect(selectEverSaved(store.getState(), "informative-variants")).toBe(false);
    expect(selectEverSaved(store.getState(), "population")).toBe(true);
  });

  it("marks complete and reopens", () => {
    const store = openDemo();
    store.dispatch(markComplete({ section: "clinical", label: "Clinical and Locus Evidence" }));
    expect(selectSectionComplete(store.getState(), "clinical")).toBe(true);
    expect(selectAnySectionComplete(store.getState())).toBe(true);
    store.dispatch(unmarkComplete({ section: "clinical", label: "Clinical and Locus Evidence", codes: "CLN_AFF" }));
    expect(selectSectionComplete(store.getState(), "clinical")).toBe(false);
    expect(selectAutoReopened(store.getState(), "clinical")).toBe(false);
  });

  it("flags an automatic reopen until dismissed or completed again", () => {
    const store = openDemo();
    store.dispatch(markComplete({ section: "population", label: "Population Observations" }));
    store.dispatch(autoReopen({ section: "population", label: "Population Observations" }));
    expect(selectSectionComplete(store.getState(), "population")).toBe(false);
    expect(selectAutoReopened(store.getState(), "population")).toBe(true);

    store.dispatch(dismissAutoReopened("population"));
    expect(selectAutoReopened(store.getState(), "population")).toBe(false);

    store.dispatch(autoReopen({ section: "population", label: "Population Observations" }));
    store.dispatch(markComplete({ section: "population", label: "Population Observations" }));
    expect(selectAutoReopened(store.getState(), "population")).toBe(false);
  });

  it("publishes a section's score, including no score", () => {
    const store = openDemo();
    const score = { code: "POP", value: -6, classifiesAlone: true };
    store.dispatch(publishSectionScore({ section: "population", label: "Population Observations", codes: "POP_FRQ, POP_HMZ", score }));
    expect(selectPublishedScore(store.getState(), "population")).toEqual(score);
    store.dispatch(publishSectionScore({ section: "predicted-effect", label: "Predicted Effect (Missense)", codes: "MIS_PRD_, SPL_PRD_", score: null }));
    expect(selectPublishedScore(store.getState(), "predicted-effect")).toBeNull();
  });

  it("keeps the published score when the section is reopened", () => {
    const store = openDemo();
    store.dispatch(publishSectionScore({ section: "functional", label: "Functional Evidence", codes: "NUL_FXN", score: { code: "NUL_FXN", value: 2 } }));
    store.dispatch(markComplete({ section: "functional", label: "Functional Data" }));
    store.dispatch(autoReopen({ section: "functional", label: "Functional Data" }));
    expect(selectPublishedScore(store.getState(), "functional")).toEqual({ code: "NUL_FXN", value: 2 });
  });

  it("resets when another record opens", () => {
    const store = openDemo();
    store.dispatch(markComplete({ section: "population", label: "Population Observations" }));
    store.dispatch(startScoring("population"));
    store.dispatch(setSavedSnapshot({ section: "population", snapshot: "x" }));
    store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
    expect(selectSectionStatus(store.getState(), "population")).toEqual({
      savedSnapshot: null,
      scoringActive: false,
      complete: false,
      autoReopened: false,
      publishedScore: null,
    });
  });
});
