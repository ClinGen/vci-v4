import { describe, expect, it } from "vitest";
import { DEMO_RESOLVED_VARIANT } from "../../lib/demoData";
import { recordOpened } from "../actions";
import { makeStore } from "../index";
import { markComplete, publishSectionScore, unmarkComplete, type PublishSectionScorePayload } from "../slices/status";
import { formatRecordTotal, selectHeaderPill, selectRecordTotal } from "./classification";

function openDemo() {
  const store = makeStore();
  store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
  return store;
}

type Store = ReturnType<typeof openDemo>;

function publish(store: Store, section: PublishSectionScorePayload["section"], score: PublishSectionScorePayload["score"]) {
  store.dispatch(publishSectionScore({ section, label: section, score }));
}

describe("record total", () => {
  it("is unscored until a section publishes a score", () => {
    const store = openDemo();
    publish(store, "predicted-effect", null);
    expect(selectRecordTotal(store.getState())).toEqual({ anyScored: false, total: 0, classification: null, classifiesAlone: false });
  });

  it("adds Population, Clinical and the Predicted Effect family", () => {
    const store = openDemo();
    publish(store, "population", { code: "POP", value: 1 });
    publish(store, "clinical", { code: "CLN", value: 2.5 });
    publish(store, "predicted-effect", { code: "NUL_PRD", value: 3 });
    expect(selectRecordTotal(store.getState())).toMatchObject({ anyScored: true, total: 6.5, classification: "Likely Pathogenic" });
  });

  it("counts only the most complete Predicted Effect stage, not their sum", () => {
    const store = openDemo();
    publish(store, "predicted-effect", { code: "NUL_PRD", value: 3 });
    publish(store, "functional", { code: "NUL_FXN", value: 4 });
    expect(selectRecordTotal(store.getState()).total).toBe(4);
    publish(store, "informative-variants", { code: "NUL", value: 5 });
    expect(selectRecordTotal(store.getState()).total).toBe(5);
  });

  it("counts a published zero", () => {
    const store = openDemo();
    publish(store, "clinical", { code: "CLN", value: 0 });
    expect(selectRecordTotal(store.getState())).toMatchObject({ anyScored: true, total: 0, classification: "Uncertain Significance" });
  });

  it("is Population's score alone when POP_FRQ classifies the variant alone", () => {
    const store = openDemo();
    publish(store, "clinical", { code: "CLN", value: 4 });
    publish(store, "predicted-effect", { code: "NUL_PRD", value: 3 });
    publish(store, "population", { code: "POP", value: -6, classifiesAlone: true });
    expect(selectRecordTotal(store.getState())).toEqual({ anyScored: true, total: -6, classification: "Benign", classifiesAlone: true });

    // The other sections count again once Population is re-saved without it.
    publish(store, "population", { code: "POP", value: -2 });
    expect(selectRecordTotal(store.getState())).toMatchObject({ total: 5, classification: "Uncertain Significance", classifiesAlone: false });
  });
});

describe("header pill", () => {
  it("stays undetermined until a section is marked complete", () => {
    const store = openDemo();
    publish(store, "population", { code: "POP", value: -6 });
    expect(selectHeaderPill(store.getState())).toEqual({ classification: null, anyScored: false, total: -6 });

    store.dispatch(markComplete({ section: "general-information", label: "General Information" }));
    expect(selectHeaderPill(store.getState())).toEqual({ classification: "Benign", anyScored: true, total: -6 });

    store.dispatch(unmarkComplete({ section: "general-information", label: "General Information" }));
    expect(selectHeaderPill(store.getState()).classification).toBeNull();
  });

  it("shows no score when a section is complete but nothing is scored", () => {
    const store = openDemo();
    store.dispatch(markComplete({ section: "clinical", label: "Clinical and Locus Evidence" }));
    expect(selectHeaderPill(store.getState())).toEqual({ classification: null, anyScored: false, total: 0 });
  });
});

describe("formatRecordTotal", () => {
  it("signs the total with one decimal, like the prototype's header", () => {
    expect(formatRecordTotal(4)).toBe("+4.0");
    expect(formatRecordTotal(0)).toBe("+0.0");
    expect(formatRecordTotal(-6)).toBe("-6.0");
    expect(formatRecordTotal(1.5)).toBe("+1.5");
  });
});
