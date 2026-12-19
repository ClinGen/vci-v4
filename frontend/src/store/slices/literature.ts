// The Literature tab's candidate papers: one list per record, one row per
// PMID however many searches found it, each with the curator's review
// status (prototype VAS:550-679, lib/literatureCandidates.ts). Also when
// each search was last run or opened, and the PMIDs flagged "Reference
// publication — do not show".
//
// The tab's curated sources live elsewhere: sources scored in Clinical and
// Locus are the clinical slice's saved probands and case-control study,
// and the not-yet-scored ones its literatureOnlyEntries (moving one in is
// store/clinical.ts moveLiteratureEntryToClinicalLocus).
//
// Adding PMIDs and reviewing a candidate need other slices' data (the PMIDs
// already curated, whether a PMID was hidden), so they go through the
// thunks in store/literature.ts. Every action here is audit-logged by the
// audit slice.
//
// Live searches (Europe PMC, ClinVar citations) and the paper details for a
// PMID come from external APIs and connect in a later phase; until then
// candidates only arrive by manual entry, without title, authors or year.
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { mergeCandidates, type CandidatePaper, type CandidateReviewStatus } from "../../lib/literatureCandidates";
import { auditStamp, recordOpened, type AuditStamp } from "../actions";

export const MANUAL_ENTRY_SEARCH_ID = "manual-entry";

export interface LiteratureState {
  candidates: CandidatePaper[];
  // When each search (by LITERATURE_SEARCHES id) was last run or its link
  // opened, in ms.
  searchLastRun: Record<string, number>;
  // PMIDs a curator flagged as reference publications. VCI-wide in the
  // prototype, which keeps the list in the browser's storage; here it
  // lasts the session and, unlike everything else, survives opening
  // another record. A shared list needs the API.
  referencePublicationPmids: string[];
}

export interface LiteratureSearchLinkOpenedPayload {
  searchId: string;
  // The search's label, for the audit entry.
  label: string;
}

export interface ManualPmidsAddedPayload {
  pmids: string[];
  // Entries that weren't a PMID, for the audit entry.
  invalidCount: number;
  // PMIDs already curated for this variant: a match starts as "Already
  // captured".
  knownPmids: string[];
}

export interface LiteratureCandidateReviewedPayload {
  pmid: string;
  status: CandidateReviewStatus;
  // Whether the PMID was a reference publication before, which decides
  // the audit entry.
  wasHidden: boolean;
}

const initialState: LiteratureState = { candidates: [], searchLastRun: {}, referencePublicationPmids: [] };

const withStamp = <P,>(payload: P) => ({ payload, meta: auditStamp() });

const literatureSlice = createSlice({
  name: "literature",
  initialState,
  reducers: {
    // A link-only search opened in a new tab: nothing comes back, but the
    // time is kept and logged like a live search's (VAS:601-612).
    // Audit-logged as "Literature search opened".
    literatureSearchLinkOpened: {
      reducer(state, action: PayloadAction<LiteratureSearchLinkOpenedPayload, string, AuditStamp>) {
        state.searchLastRun[action.payload.searchId] = Date.parse(action.meta.at);
      },
      prepare: (payload: LiteratureSearchLinkOpenedPayload) => withStamp(payload),
    },
    // Merged like a search's hits, so a PMID a later search finds gets both
    // tags rather than a second row (VAS:639-679). Audit-logged as
    // "Literature PMIDs added manually".
    manualPmidsAdded: {
      reducer(state, action: PayloadAction<ManualPmidsAddedPayload, string, AuditStamp>) {
        const { pmids, knownPmids } = action.payload;
        const hits = pmids.map((pmid) => ({ pmid, title: null, authors: null, year: null, journal: null }));
        state.candidates = mergeCandidates(
          state.candidates,
          hits,
          MANUAL_ENTRY_SEARCH_ID,
          new Set(knownPmids),
          new Set(state.referencePublicationPmids),
        );
        state.searchLastRun[MANUAL_ENTRY_SEARCH_ID] = Date.parse(action.meta.at);
      },
      prepare: (payload: ManualPmidsAddedPayload) => withStamp(payload),
    },
    // Flagging a reference publication adds it to the hidden list; moving
    // it to any other status takes it off (VAS:614-637). Audit-logged.
    literatureCandidateReviewed: {
      reducer(state, action: PayloadAction<LiteratureCandidateReviewedPayload, string, AuditStamp>) {
        const { pmid, status } = action.payload;
        const candidate = state.candidates.find((c) => c.pmid === pmid);
        if (candidate) {
          candidate.reviewStatus = status;
          candidate.reviewedAtMs = Date.parse(action.meta.at);
        }
        const hidden = state.referencePublicationPmids.includes(pmid);
        if (status === "reference-publication" && !hidden) state.referencePublicationPmids.push(pmid);
        if (status !== "reference-publication" && hidden) {
          state.referencePublicationPmids = state.referencePublicationPmids.filter((p) => p !== pmid);
        }
      },
      prepare: (payload: LiteratureCandidateReviewedPayload) => withStamp(payload),
    },
  },
  extraReducers: (builder) => {
    builder.addCase(recordOpened, (state) => ({ ...initialState, referencePublicationPmids: state.referencePublicationPmids }));
  },
  selectors: {
    selectLiteratureCandidates: (state) => state.candidates,
    selectLiteratureSearchLastRun: (state) => state.searchLastRun,
    selectReferencePublicationPmids: (state) => state.referencePublicationPmids,
  },
});

export const { literatureSearchLinkOpened, manualPmidsAdded, literatureCandidateReviewed } = literatureSlice.actions;
export const { selectLiteratureCandidates, selectLiteratureSearchLastRun, selectReferencePublicationPmids } = literatureSlice.selectors;

export default literatureSlice;
