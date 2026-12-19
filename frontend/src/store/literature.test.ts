import { describe, expect, it } from "vitest";
import { DEMO_RESOLVED_VARIANT } from "../lib/demoData";
import { recordOpened } from "./actions";
import { moveLiteratureEntryToClinicalLocus } from "./clinical";
import { makeStore } from "./index";
import { addManualPmids, parseManualPmids, reviewLiteratureCandidate } from "./literature";
import { selectAuditEntries } from "./slices/audit";
import { selectLiteratureCandidates, selectReferencePublicationPmids } from "./slices/literature";

type Store = ReturnType<typeof makeStore>;

function openDemo(): Store {
  const store = makeStore();
  store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
  return store;
}

const statusOf = (store: Store, pmid: string) => selectLiteratureCandidates(store.getState()).find((c) => c.pmid === pmid)?.reviewStatus;

describe("parseManualPmids", () => {
  it("keeps numeric PMIDs, with or without a PMID prefix, once each, and counts the rest", () => {
    expect(parseManualPmids(" 123, PMID:456,pmid 789, abc, 123 ,, 12a ")).toEqual({ pmids: ["123", "456", "789"], invalidCount: 2 });
    expect(parseManualPmids("")).toEqual({ pmids: [], invalidCount: 0 });
  });
});

describe("addManualPmids", () => {
  it("adds the PMIDs and returns the counts for the feedback line", () => {
    const store = openDemo();
    expect(store.dispatch(addManualPmids("111, nope"))).toEqual({ addedCount: 1, invalidCount: 1 });
    expect(selectLiteratureCandidates(store.getState()).map((c) => c.pmid)).toEqual(["111"]);
  });

  it("adds and logs nothing when no entry is a PMID", () => {
    const store = openDemo();
    const before = selectAuditEntries(store.getState()).length;
    expect(store.dispatch(addManualPmids("nope, also nope"))).toEqual({ addedCount: 0, invalidCount: 2 });
    expect(selectLiteratureCandidates(store.getState())).toEqual([]);
    expect(selectAuditEntries(store.getState())).toHaveLength(before);
  });

  it("flags PMIDs already curated for this variant, scored or not", () => {
    const store = openDemo();
    // demo-lit-1 cites 29374233; moving it scores it in Clinical and Locus.
    store.dispatch(moveLiteratureEntryToClinicalLocus("demo-lit-1"));
    // 29374233: a saved proband (and demo-lit-2); 31447099: a not-yet-applied
    // proband; 34112049: a not-yet-applied case-control study.
    store.dispatch(addManualPmids("29374233, 31447099, 34112049, 111"));
    expect(statusOf(store, "29374233")).toBe("already-captured");
    expect(statusOf(store, "31447099")).toBe("already-captured");
    expect(statusOf(store, "34112049")).toBe("already-captured");
    expect(statusOf(store, "111")).toBe("unreviewed");
  });
});

describe("reviewLiteratureCandidate", () => {
  it("logs un-hiding a reference publication as such", () => {
    const store = openDemo();
    store.dispatch(addManualPmids("111"));
    store.dispatch(reviewLiteratureCandidate("111", "reference-publication"));
    expect(selectReferencePublicationPmids(store.getState())).toEqual(["111"]);
    store.dispatch(reviewLiteratureCandidate("111", "unreviewed"));
    expect(selectReferencePublicationPmids(store.getState())).toEqual([]);
    expect(selectAuditEntries(store.getState()).map((e) => e.action).slice(-2)).toEqual([
      "Marked as reference publication (hidden VCI-wide)",
      "Un-hid reference publication (VCI-wide)",
    ]);
  });
});
