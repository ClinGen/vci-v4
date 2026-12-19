import { describe, expect, it } from "vitest";
import { DEMO_RESOLVED_VARIANT } from "../lib/demoData";
import { canonicalJson } from "../lib/curationDocument";
import { recordOpened } from "./actions";
import { makeStore, type RootState } from "./index";
import { autoReopenIfComplete, depsChanged, isEvidenceSaved, setSectionEvidenceSaved } from "./sectionStatus";
import { selectAuditEntries } from "./slices/audit";
import { setDiseaseTerm } from "./slices/record";
import { markComplete } from "./slices/status";

function openDemo() {
  const store = makeStore();
  store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
  return store;
}

// Stands in for a section's inputs until the tab slices exist.
const selectSnapshot = (state: RootState) => canonicalJson({ disease: state.record.condition.label });

describe("isEvidenceSaved", () => {
  it("is saved only while the inputs match the snapshot", () => {
    expect(isEvidenceSaved(null, "{}")).toBe(false);
    expect(isEvidenceSaved('{"a":1}', '{"a":1}')).toBe(true);
    expect(isEvidenceSaved('{"a":1}', '{"a":2}')).toBe(false);
  });
});

describe("depsChanged", () => {
  const items = [1];

  it("is false on the first call", () => {
    expect(depsChanged(undefined, [1, "a"])).toBe(false);
  });

  it("compares each value by identity", () => {
    expect(depsChanged([1, "a", items], [1, "a", items])).toBe(false);
    expect(depsChanged([1, "a", items], [1, "a", [1]])).toBe(true);
    expect(depsChanged([1, "a"], [1, "b"])).toBe(true);
    expect(depsChanged([NaN], [NaN])).toBe(false);
  });

  it("treats a different length as a change", () => {
    expect(depsChanged([1], [1, 2])).toBe(true);
  });
});

describe("setSectionEvidenceSaved", () => {
  it("snapshots the inputs as they are when dispatched", () => {
    const store = openDemo();
    store.dispatch(setDiseaseTerm("Li-Fraumeni syndrome"));
    store.dispatch(setSectionEvidenceSaved("clinical", selectSnapshot, true));
    const saved = store.getState().status.clinical.savedSnapshot;
    expect(saved).toBe(canonicalJson({ disease: "Li-Fraumeni syndrome" }));
    expect(isEvidenceSaved(saved, selectSnapshot(store.getState()))).toBe(true);

    store.dispatch(setDiseaseTerm("Breast cancer"));
    expect(isEvidenceSaved(saved, selectSnapshot(store.getState()))).toBe(false);
  });

  it("clears the snapshot", () => {
    const store = openDemo();
    store.dispatch(setSectionEvidenceSaved("clinical", selectSnapshot, true));
    store.dispatch(setSectionEvidenceSaved("clinical", selectSnapshot, false));
    expect(store.getState().status.clinical.savedSnapshot).toBeNull();
  });
});

describe("autoReopenIfComplete", () => {
  it("does nothing to a section that isn't complete", () => {
    const store = openDemo();
    store.dispatch(autoReopenIfComplete("population", "Population Observations"));
    expect(store.getState().status.population.autoReopened).toBe(false);
    expect(selectAuditEntries(store.getState())).toHaveLength(2);
  });

  it("reopens a complete section and logs it", () => {
    const store = openDemo();
    store.dispatch(markComplete({ section: "population", label: "Population Observations" }));
    store.dispatch(autoReopenIfComplete("population", "Population Observations"));
    expect(store.getState().status.population).toMatchObject({ complete: false, autoReopened: true });
    expect(selectAuditEntries(store.getState()).at(-1)?.action).toBe("Reopened automatically");
  });
});
