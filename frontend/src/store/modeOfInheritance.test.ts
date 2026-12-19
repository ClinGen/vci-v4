import { describe, expect, it } from "vitest";
import { DEMO_RESOLVED_VARIANT } from "../lib/demoData";
import type { Proband } from "../lib/scoring";
import { recordOpened } from "./actions";
import { makeStore } from "./index";
import {
  cancelModeOfInheritanceChange,
  confirmModeOfInheritanceChange,
  countProbandsNeedingMoiReview,
  requestModeOfInheritanceChange,
  selectPendingMoiAffectedCount,
} from "./modeOfInheritance";
import { saveProband } from "./clinical";
import { selectAuditEntries } from "./slices/audit";
import { updateProbandDraft } from "./slices/clinical";
import { selectModeOfInheritance } from "./slices/record";
import { markComplete, selectSectionComplete } from "./slices/status";
import { selectPendingModeOfInheritance, setPendingModeOfInheritance } from "./slices/ui";

const AD = "Autosomal dominant inheritance (HP:0000006)";
const AR = "Autosomal recessive inheritance (HP:0000007)";

function openDemo() {
  const store = makeStore();
  store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
  return store;
}

function loggedAfterOpening(store: ReturnType<typeof openDemo>) {
  return selectAuditEntries(store.getState())
    .slice(2)
    .map(({ action, detail, codes }) => ({ action, detail, codes }));
}

describe("countProbandsNeedingMoiReview", () => {
  // Only the fields needsMoiReview reads.
  const proband = (clnTableAtSave: string | undefined, extra: Partial<Proband> = {}) =>
    ({ clnTableAtSave, ...extra }) as Proband;

  it("counts saved probands scored from a different CLN_AFF table", () => {
    const probands = [proband("monoallelic"), proband("biallelic"), proband(undefined), proband("monoallelic", { sex: "Female" })];
    expect(countProbandsNeedingMoiReview(probands, AD)).toBe(1);
    expect(countProbandsNeedingMoiReview(probands, AR)).toBe(2);
    expect(countProbandsNeedingMoiReview(probands, "X-linked recessive inheritance (HP:0001419)")).toBe(2);
    expect(countProbandsNeedingMoiReview([], AR)).toBe(0);
  });
});

describe("changing mode of inheritance", () => {
  it("applies at once and logs it when no saved proband is affected", () => {
    const store = openDemo();
    store.dispatch(requestModeOfInheritanceChange(AD));
    expect(selectModeOfInheritance(store.getState()).value).toBe(AD);
    expect(selectPendingModeOfInheritance(store.getState())).toBeNull();
    expect(loggedAfterOpening(store)).toEqual([{ action: "Mode of inheritance set", detail: AD, codes: "" }]);
  });

  it("confirms a pending change, reopens a completed Clinical tab and logs the change", () => {
    const store = openDemo();
    store.dispatch(requestModeOfInheritanceChange(AD));
    store.dispatch(markComplete({ section: "clinical", label: "Clinical and Locus Evidence" }));
    // No saved probands, so nothing pends on its own; set the pending
    // change directly.
    store.dispatch(setPendingModeOfInheritance(AR));
    expect(selectPendingMoiAffectedCount(store.getState())).toBe(0);

    store.dispatch(confirmModeOfInheritanceChange());
    expect(selectModeOfInheritance(store.getState()).value).toBe(AR);
    expect(selectPendingModeOfInheritance(store.getState())).toBeNull();
    expect(selectSectionComplete(store.getState(), "clinical")).toBe(false);
    expect(loggedAfterOpening(store).slice(2)).toEqual([
      { action: "Reopened for editing", detail: "Clinical and Locus Evidence", codes: "CLN_AFF" },
      { action: "Mode of inheritance changed", detail: `${AD} → ${AR} (0 probands now need review)`, codes: "" },
    ]);
  });

  it("waits for confirmation when saved probands would be scored from another CLN_AFF table", () => {
    const store = openDemo();
    store.dispatch(requestModeOfInheritanceChange(AD));
    store.dispatch(updateProbandDraft({ source: "PMID", label: "Case 1" }));
    store.dispatch(saveProband());
    store.dispatch(updateProbandDraft({ source: "PMID", label: "Case 2" }));
    store.dispatch(saveProband());

    store.dispatch(requestModeOfInheritanceChange(AR));
    expect(selectModeOfInheritance(store.getState()).value).toBe(AD);
    expect(selectPendingModeOfInheritance(store.getState())).toBe(AR);
    expect(selectPendingMoiAffectedCount(store.getState())).toBe(2);

    store.dispatch(confirmModeOfInheritanceChange());
    expect(selectModeOfInheritance(store.getState()).value).toBe(AR);
    expect(loggedAfterOpening(store).at(-1)).toEqual({
      action: "Mode of inheritance changed",
      detail: `${AD} → ${AR} (2 probands now need review)`,
      codes: "",
    });
  });

  it("leaves an incomplete Clinical tab alone on confirm", () => {
    const store = openDemo();
    store.dispatch(setPendingModeOfInheritance(AR));
    store.dispatch(confirmModeOfInheritanceChange());
    expect(loggedAfterOpening(store).map((e) => e.action)).toEqual(["Mode of inheritance changed"]);
  });

  it("does nothing on confirm with nothing pending", () => {
    const store = openDemo();
    store.dispatch(confirmModeOfInheritanceChange());
    expect(selectModeOfInheritance(store.getState()).value).toBe("");
    expect(loggedAfterOpening(store)).toEqual([]);
  });

  it("cancels a pending change without applying or logging it", () => {
    const store = openDemo();
    store.dispatch(setPendingModeOfInheritance(AR));
    store.dispatch(cancelModeOfInheritanceChange());
    expect(selectPendingModeOfInheritance(store.getState())).toBeNull();
    expect(selectModeOfInheritance(store.getState()).value).toBe("");
    expect(loggedAfterOpening(store)).toEqual([]);
  });
});
