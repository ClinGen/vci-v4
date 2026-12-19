import { describe, expect, it } from "vitest";
import { DEMO_RESOLVED_VARIANT } from "../../lib/demoData";
import { recordOpened } from "../actions";
import { makeStore } from "../index";
import { CURATOR_NAME, selectAuditEntries } from "./audit";
import {
  editSummaryStatement,
  selectSummaryStatement,
  selectSummaryStatementSaved,
  setSummaryStatement,
  summaryStatementSaved,
} from "./summary";

function openDemo() {
  const store = makeStore();
  store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
  return store;
}

const lastAudit = (store: ReturnType<typeof openDemo>) => selectAuditEntries(store.getState()).at(-1);

describe("summary slice", () => {
  it("starts with an empty, unsaved statement", () => {
    const store = openDemo();
    expect(selectSummaryStatement(store.getState())).toBe("");
    expect(selectSummaryStatementSaved(store.getState())).toBe(false);
  });

  it("saves the statement, audit-logs it, and unlocks it again on Edit", () => {
    const store = openDemo();
    store.dispatch(setSummaryStatement("Seen in 3 unrelated probands."));
    const entriesBefore = selectAuditEntries(store.getState()).length;

    store.dispatch(summaryStatementSaved());
    expect(selectSummaryStatementSaved(store.getState())).toBe(true);
    expect(lastAudit(store)).toMatchObject({ who: CURATOR_NAME, action: "Summary statement saved", detail: "", codes: "" });

    // Edit isn't logged, as in the prototype, and keeps the text.
    store.dispatch(editSummaryStatement());
    expect(selectSummaryStatementSaved(store.getState())).toBe(false);
    expect(selectSummaryStatement(store.getState())).toBe("Seen in 3 unrelated probands.");
    expect(selectAuditEntries(store.getState())).toHaveLength(entriesBefore + 1);
  });

  it("resets when another record opens", () => {
    const store = openDemo();
    store.dispatch(setSummaryStatement("Draft"));
    store.dispatch(summaryStatementSaved());
    store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
    expect(store.getState().summary).toEqual({ statement: "", statementSaved: false });
  });
});
