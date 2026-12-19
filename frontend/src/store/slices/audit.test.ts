import { describe, expect, it } from "vitest";
import { DEMO_RESOLVED_VARIANT } from "../../lib/demoData";
import { recordOpened } from "../actions";
import { makeStore } from "../index";
import {
  CURATOR_NAME,
  SYSTEM_NAME,
  addPrivateNote,
  formatAuditTime,
  logAudit,
  selectAuditEntries,
  selectPrivateNotes,
} from "./audit";
import { setExonPresence } from "./record";
import { autoReopen, markComplete, publishSectionScore, unmarkComplete } from "./status";

function openDemo() {
  const store = makeStore();
  store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
  return store;
}

// The columns the System Notes table shows.
function rows(store: ReturnType<typeof openDemo>) {
  return selectAuditEntries(store.getState()).map(({ who, action, detail, codes }) => ({ who, action, detail, codes }));
}

describe("audit slice", () => {
  it("seeds a new record with Record created and Opened record", () => {
    const store = openDemo();
    expect(rows(store)).toEqual([
      { who: SYSTEM_NAME, action: "Record created", detail: "CA000072 / NM_000546.6(TP53):c.215C>G (p.Pro72Arg)", codes: "" },
      { who: CURATOR_NAME, action: "Opened record", detail: "", codes: "" },
    ]);
    const [created, opened] = selectAuditEntries(store.getState());
    expect(created.id).not.toBe(opened.id);
    expect(Number.isNaN(Date.parse(created.at))).toBe(false);
  });

  it("leaves a missing title out of Record created", () => {
    const store = makeStore();
    store.dispatch(recordOpened({ ...DEMO_RESOLVED_VARIANT, communityStandardTitle: null }));
    expect(rows(store)[0].detail).toBe("CA000072");
  });

  it("appends logged actions with defaults for detail and codes", () => {
    const store = openDemo();
    store.dispatch(logAudit({ action: "Started Population Observations scoring" }));
    store.dispatch(logAudit({ action: "Mode of inheritance set", detail: "Autosomal dominant", codes: "" }));
    expect(rows(store).slice(2)).toEqual([
      { who: CURATOR_NAME, action: "Started Population Observations scoring", detail: "", codes: "" },
      { who: CURATOR_NAME, action: "Mode of inheritance set", detail: "Autosomal dominant", codes: "" },
    ]);
  });

  it("logs completion changes from the status actions", () => {
    const store = openDemo();
    store.dispatch(markComplete({ section: "population", label: "Population Observations", codes: "POP_FRQ, POP_HMZ" }));
    store.dispatch(autoReopen({ section: "population", label: "Population Observations" }));
    store.dispatch(unmarkComplete({ section: "clinical", label: "Clinical and Locus Evidence", codes: "CLN_AFF" }));
    expect(rows(store).slice(2)).toEqual([
      { who: CURATOR_NAME, action: "Marked complete", detail: "Population Observations", codes: "POP_FRQ, POP_HMZ" },
      { who: CURATOR_NAME, action: "Reopened automatically", detail: "Population Observations", codes: "data changed after being marked complete" },
      { who: CURATOR_NAME, action: "Reopened for editing", detail: "Clinical and Locus Evidence", codes: "CLN_AFF" },
    ]);
  });

  it("names the published score in Evidence saved", () => {
    const store = openDemo();
    store.dispatch(publishSectionScore({ section: "population", label: "Population Observations", codes: "POP_FRQ, POP_HMZ", score: { code: "POP", value: -6 } }));
    store.dispatch(publishSectionScore({ section: "clinical", label: "Clinical and Locus Evidence", codes: "CLN_AFF", score: { code: "CLN", value: 1.5 } }));
    store.dispatch(publishSectionScore({ section: "predicted-effect", label: "Predicted Effect (Missense)", codes: "MIS_PRD_, SPL_PRD_", score: null }));
    expect(rows(store).slice(2).map((r) => r.codes)).toEqual([
      "POP_FRQ, POP_HMZ — POP = −6.0",
      "CLN_AFF — CLN = +1.5",
      "MIS_PRD_, SPL_PRD_ — no single score available yet for this variant type",
    ]);
  });

  it("logs exon presence with the answering tab", () => {
    const store = openDemo();
    store.dispatch(setExonPresence({ value: "few", tabLabel: "Clinical and Locus" }));
    store.dispatch(setExonPresence({ value: "", tabLabel: "Predicted Effect" }));
    expect(rows(store).slice(2)).toEqual([
      { who: CURATOR_NAME, action: "Exon presence set", detail: "Few clinically-relevant transcripts (answered on Clinical and Locus)", codes: "" },
      { who: CURATOR_NAME, action: "Exon presence set", detail: "cleared (answered on Predicted Effect)", codes: "" },
    ]);
  });

  it("adds trimmed private notes with tags and ignores blank ones", () => {
    const store = openDemo();
    store.dispatch(addPrivateNote("   "));
    store.dispatch(addPrivateNote("  Check the segregation data  ", { code: "LOC_SEG" }));
    const [note] = selectPrivateNotes(store.getState());
    store.dispatch(addPrivateNote("Agreed", { parentId: note.id, source: "PMID 123" }));
    const notes = selectPrivateNotes(store.getState());
    expect(notes.map(({ who, text, parentId, code, source }) => ({ who, text, parentId, code, source }))).toEqual([
      { who: CURATOR_NAME, text: "Check the segregation data", parentId: null, code: "LOC_SEG", source: "" },
      { who: CURATOR_NAME, text: "Agreed", parentId: note.id, code: "", source: "PMID 123" },
    ]);
  });

  it("starts over when another record opens", () => {
    const store = openDemo();
    store.dispatch(logAudit({ action: "Something" }));
    store.dispatch(addPrivateNote("A note"));
    store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
    expect(rows(store).map((r) => r.action)).toEqual(["Record created", "Opened record"]);
    expect(selectPrivateNotes(store.getState())).toEqual([]);
  });

  it("formats times like the prototype", () => {
    expect(formatAuditTime("2026-12-18T09:05:42.123Z")).toBe("2026-12-18 09:05");
  });
});
