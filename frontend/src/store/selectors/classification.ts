// The record's total score and classification, from the section scores
// curators published with Save Evidence (VAS:222-241, 1775-1796). Read by
// the header pill and the Summary banner, so they always agree.
import { createSelector } from "@reduxjs/toolkit";
import { classificationFor } from "../../lib/scoring";
import { selectAnySectionComplete, selectStatus, type StatusState } from "../slices/status";

export interface RecordTotal {
  // false until any section that counts has a published score.
  anyScored: boolean;
  total: number;
  // null until anyScored.
  classification: string | null;
  // Population was saved with POP_FRQ classifying the variant alone
  // (Supplement 3 Figure 1's >=15x DAFT "No" branch).
  classifiesAlone: boolean;
}

export function recordTotalFrom(status: StatusState): RecordTotal {
  const pop = status.population.publishedScore;
  const popValue = pop?.value ?? null;
  const classifiesAlone = !!pop?.classifiesAlone;
  const clnValue = status.clinical.publishedScore?.value ?? null;
  // Each Predicted Effect stage already includes the stages before it
  // (Functional builds on Predicted Effect, Informative on Functional), so
  // the most complete published stage counts, not their sum.
  const peFamilyValue =
    status["informative-variants"].publishedScore?.value ??
    status.functional.publishedScore?.value ??
    status["predicted-effect"].publishedScore?.value ??
    null;

  // "POP_FRQ -6.0, all other criteria NA": the total is Population's
  // alone. Other sections' published scores stay stored and count again
  // if Population is re-saved without it.
  const anyScored = classifiesAlone ? popValue !== null : popValue !== null || peFamilyValue !== null || clnValue !== null;
  const total = classifiesAlone ? (popValue ?? 0) : (popValue ?? 0) + (peFamilyValue ?? 0) + (clnValue ?? 0);
  return { anyScored, total, classification: anyScored ? classificationFor(total) : null, classifiesAlone };
}

export const selectRecordTotal = createSelector([selectStatus], recordTotalFrom);

// The header pill stays "Not yet determined" until a curator has marked at
// least one section complete, so it never shows a score nobody signed off
// on. The Summary banner shows the total regardless (VAS:1788-1796).
export const selectHeaderPill = createSelector([selectRecordTotal, selectAnySectionComplete], (record, anyComplete) => ({
  classification: anyComplete ? record.classification : null,
  anyScored: anyComplete && record.anyScored,
  total: record.total,
}));

// "+4.0", "-6.0", "+0.0": the header pill's and Summary banner's format.
export function formatRecordTotal(total: number): string {
  return `${total >= 0 ? "+" : ""}${total.toFixed(1)}`;
}
