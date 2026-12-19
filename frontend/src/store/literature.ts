// The Literature tab's candidate-paper actions that need other slices'
// data (prototype VAS:614-679). Moving a not-yet-applied source into
// Clinical and Locus is store/clinical.ts moveLiteratureEntryToClinicalLocus.
import type { CandidateReviewStatus } from "../lib/literatureCandidates";
import type { AppThunk } from "./index";
import { selectKnownPmids } from "./selectors/literature";
import { literatureCandidateReviewed, manualPmidsAdded } from "./slices/literature";

export interface ParsedPmids {
  pmids: string[];
  // Entries that weren't a PMID.
  invalidCount: number;
}

// Comma-separated input: each entry is a bare PMID, optionally prefixed
// "PMID" or "PMID:"; anything else is counted as invalid rather than
// silently dropped. A repeated PMID is added once and isn't invalid (the
// prototype counted repeats as invalid entries).
export function parseManualPmids(rawInput: string): ParsedPmids {
  const tokens = rawInput
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const valid = tokens.map((s) => s.replace(/^PMID:?\s*/i, "").trim()).filter((s) => /^\d+$/.test(s));
  return { pmids: Array.from(new Set(valid)), invalidCount: tokens.length - valid.length };
}

export interface ManualPmidsResult {
  addedCount: number;
  invalidCount: number;
}

// "Add": adds each PMID as a candidate, without title, authors or year
// until the Europe PMC lookup connects in a later phase. Returns the
// counts the input's feedback line reports. Nothing is added or logged
// when no entry is a PMID.
export function addManualPmids(rawInput: string): AppThunk<ManualPmidsResult> {
  return (dispatch, getState) => {
    const { pmids, invalidCount } = parseManualPmids(rawInput);
    if (pmids.length === 0) return { addedCount: 0, invalidCount };
    dispatch(manualPmidsAdded({ pmids, invalidCount, knownPmids: selectKnownPmids(getState()) }));
    return { addedCount: pmids.length, invalidCount };
  };
}

// A candidate's review select, and a hidden reference publication's
// Un-hide.
export function reviewLiteratureCandidate(pmid: string, status: CandidateReviewStatus): AppThunk {
  return (dispatch, getState) => {
    const wasHidden = getState().literature.referencePublicationPmids.includes(pmid);
    dispatch(literatureCandidateReviewed({ pmid, status, wasHidden }));
  };
}
