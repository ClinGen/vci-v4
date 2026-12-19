import { describe, expect, it } from "vitest";
import { DEMO_RESOLVED_VARIANT } from "../../lib/demoData";
import { recordOpened } from "../actions";
import { makeStore } from "../index";
import { selectAuditEntries } from "./audit";
import {
  MANUAL_ENTRY_SEARCH_ID,
  literatureCandidateReviewed,
  literatureSearchLinkOpened,
  manualPmidsAdded,
  selectLiteratureCandidates,
  selectLiteratureSearchLastRun,
  selectReferencePublicationPmids,
} from "./literature";

type Store = ReturnType<typeof makeStore>;

function openDemo(): Store {
  const store = makeStore();
  store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
  return store;
}

const lastEntry = (store: Store) => {
  const { action, detail, codes } = selectAuditEntries(store.getState()).at(-1)!;
  return { action, detail, codes };
};

describe("literature slice", () => {
  it("starts a record with no candidates", () => {
    const state = openDemo().getState();
    expect(selectLiteratureCandidates(state)).toEqual([]);
    expect(selectLiteratureSearchLastRun(state)).toEqual({});
  });

  it("keeps when a search link was opened, and logs it", () => {
    const store = openDemo();
    store.dispatch(literatureSearchLinkOpened({ searchId: "litvar", label: "Search for this variant in LitVar2" }));
    expect(typeof selectLiteratureSearchLastRun(store.getState()).litvar).toBe("number");
    expect(lastEntry(store)).toEqual({ action: "Literature search opened", detail: "Search for this variant in LitVar2", codes: "" });
  });

  it("adds PMIDs as unreviewed candidates without details, flags known ones, and logs it", () => {
    const store = openDemo();
    store.dispatch(manualPmidsAdded({ pmids: ["111", "222"], invalidCount: 1, knownPmids: ["222"] }));
    const candidates = selectLiteratureCandidates(store.getState());
    expect(candidates).toEqual([
      { pmid: "111", title: null, authors: null, year: null, journal: null, foundVia: [MANUAL_ENTRY_SEARCH_ID], reviewStatus: "unreviewed", reviewedBy: null, reviewedAtMs: null, note: "" },
      { pmid: "222", title: null, authors: null, year: null, journal: null, foundVia: [MANUAL_ENTRY_SEARCH_ID], reviewStatus: "already-captured", reviewedBy: null, reviewedAtMs: null, note: "" },
    ]);
    expect(typeof selectLiteratureSearchLastRun(store.getState())[MANUAL_ENTRY_SEARCH_ID]).toBe("number");
    expect(lastEntry(store)).toEqual({
      action: "Literature PMIDs added manually",
      detail: "111, 222",
      codes: "1 entry skipped (not a valid PMID)",
    });
  });

  it("adds a PMID already listed once, keeping its review", () => {
    const store = openDemo();
    store.dispatch(manualPmidsAdded({ pmids: ["111"], invalidCount: 0, knownPmids: [] }));
    store.dispatch(literatureCandidateReviewed({ pmid: "111", status: "relevant", wasHidden: false }));
    store.dispatch(manualPmidsAdded({ pmids: ["111"], invalidCount: 0, knownPmids: [] }));
    const candidates = selectLiteratureCandidates(store.getState());
    expect(candidates).toHaveLength(1);
    expect(candidates[0]).toMatchObject({ reviewStatus: "relevant", foundVia: [MANUAL_ENTRY_SEARCH_ID] });
    expect(lastEntry(store).codes).toBe("");
  });

  it("records a review, with when it happened", () => {
    const store = openDemo();
    store.dispatch(manualPmidsAdded({ pmids: ["111"], invalidCount: 0, knownPmids: [] }));
    store.dispatch(literatureCandidateReviewed({ pmid: "111", status: "not-relevant", wasHidden: false }));
    const [candidate] = selectLiteratureCandidates(store.getState());
    expect(candidate.reviewStatus).toBe("not-relevant");
    expect(typeof candidate.reviewedAtMs).toBe("number");
    expect(lastEntry(store)).toEqual({ action: "Literature candidate reviewed", detail: "PMID 111", codes: "not-relevant" });
  });

  it("hides a reference publication, including when added again, until un-hidden", () => {
    const store = openDemo();
    store.dispatch(manualPmidsAdded({ pmids: ["111"], invalidCount: 0, knownPmids: [] }));
    store.dispatch(literatureCandidateReviewed({ pmid: "111", status: "reference-publication", wasHidden: false }));
    expect(selectReferencePublicationPmids(store.getState())).toEqual(["111"]);
    expect(lastEntry(store)).toEqual({ action: "Marked as reference publication (hidden VCI-wide)", detail: "PMID 111", codes: "reference-publication" });

    store.dispatch(literatureCandidateReviewed({ pmid: "111", status: "unreviewed", wasHidden: true }));
    expect(selectReferencePublicationPmids(store.getState())).toEqual([]);
    expect(lastEntry(store)).toEqual({ action: "Un-hid reference publication (VCI-wide)", detail: "PMID 111", codes: "unreviewed" });
  });

  it("keeps the reference-publication list when another record opens, and starts its candidates fresh", () => {
    const store = openDemo();
    store.dispatch(manualPmidsAdded({ pmids: ["111"], invalidCount: 0, knownPmids: [] }));
    store.dispatch(literatureCandidateReviewed({ pmid: "111", status: "reference-publication", wasHidden: false }));
    store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
    expect(selectLiteratureCandidates(store.getState())).toEqual([]);
    expect(selectReferencePublicationPmids(store.getState())).toEqual(["111"]);
    // A hidden PMID found again on the new record starts hidden.
    store.dispatch(manualPmidsAdded({ pmids: ["111"], invalidCount: 0, knownPmids: [] }));
    expect(selectLiteratureCandidates(store.getState())[0].reviewStatus).toBe("reference-publication");
  });
});
