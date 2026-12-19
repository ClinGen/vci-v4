import { describe, expect, it } from "vitest";
import { DEMO_RESOLVED_VARIANT } from "../../lib/demoData";
import { recordOpened } from "../actions";
import { makeStore } from "../index";
import { setModeOfInheritance } from "../slices/record";
import { markComplete, publishSectionScore, startScoring } from "../slices/status";
import { selectSectionNav } from "./navigation";

const AD = "Autosomal dominant inheritance (HP:0000006)";

function openDemo() {
  const store = makeStore();
  store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
  return store;
}

function statuses(store: ReturnType<typeof openDemo>) {
  const nav = selectSectionNav(store.getState());
  return Object.fromEntries(Object.entries(nav).map(([section, { status }]) => [section, status]));
}

describe("sidebar section status", () => {
  it("shows General Information in progress and everything else not started", () => {
    expect(statuses(openDemo())).toEqual({
      "general-information": "in-progress",
      population: "not-started",
      clinical: "not-started",
      "predicted-effect": "not-started",
      functional: "not-started",
      "informative-variants": "not-started",
    });
  });

  it("shows Population and Predicted Effect in progress once scoring starts with mode of inheritance set", () => {
    const store = openDemo();
    store.dispatch(startScoring("population"));
    store.dispatch(startScoring("predicted-effect"));
    expect(statuses(store).population).toBe("not-started");

    store.dispatch(setModeOfInheritance(AD));
    expect(statuses(store)).toMatchObject({ population: "in-progress", "predicted-effect": "in-progress" });
  });

  it("shows complete sections as complete, locked or not", () => {
    const store = openDemo();
    store.dispatch(markComplete({ section: "functional", label: "Functional Data" }));
    store.dispatch(markComplete({ section: "general-information", label: "General Information" }));
    expect(statuses(store)).toMatchObject({ functional: "complete", "general-information": "complete" });
  });

  it("carries the published score and completion for the badge", () => {
    const store = openDemo();
    const score = { code: "POP", value: -6 };
    store.dispatch(publishSectionScore({ section: "population", label: "Population Observations", score }));
    store.dispatch(markComplete({ section: "population", label: "Population Observations" }));
    expect(selectSectionNav(store.getState()).population).toEqual({ status: "complete", complete: true, publishedScore: score });
    expect(selectSectionNav(store.getState()).clinical.publishedScore).toBeNull();
  });
});
