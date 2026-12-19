// The open variant's ClinVar data (slices/clinvar.ts), as the tabs show it:
// General Information's summary and Germline Interpretations table,
// Population's classification hint for the >=15x DAFT check (VAS:1977),
// and the PMIDs submitters cited, for the Literature tab's ClinVar
// citations search (VAS:572).
import { createSelector } from "@reduxjs/toolkit";
import type { ClinVarGermlineSubmission, ClinVarSummary } from "../../lib/clinvarClient";
import { GERMLINE_INTERPRETATIONS } from "../../lib/referenceData";
import { selectClinvar } from "../slices/clinvar";
import type { LookupStatus } from "../slices/predictedEffect";

export type ClinvarStatus = LookupStatus;

export interface ClinvarLookup {
  status: ClinvarStatus;
  summary: ClinVarSummary | null;
}

export const selectClinvarLookup = createSelector(
  [selectClinvar],
  (clinvar): ClinvarLookup => ({ status: clinvar.status, summary: clinvar.data?.summary ?? null }),
);

// Every PMID cited across the germline submissions, once each.
export const selectClinvarCitedPmids = createSelector([selectClinvar], (clinvar): string[] =>
  Array.from(new Set((clinvar.data?.submissions ?? []).flatMap((s) => s.citedPmids))),
);

// The Germline Interpretations table's rows: the fetched submissions, or
// the fallback (empty) until there are any (GeneralInformationSection.jsx:20-27).
export const selectGermlineInterpretations = createSelector(
  [selectClinvar],
  (clinvar): readonly ClinVarGermlineSubmission[] =>
    clinvar.data?.submissions.length ? clinvar.data.submissions : GERMLINE_INTERPRETATIONS,
);

// The table shows every submission evaluated in the last three years, or
// the newest three, whichever is more; the rest sit behind "Show all"
// (GeneralInformationSection.jsx:15-30). "Last three years" is relative to
// the prototype's ~2026 curation date.
export const RECENT_CUTOFF_YEAR = 2023;

// The year of a last-evaluated date, in ClinVar's XML form ("2017-08-18")
// or a display form ("Aug 18, 2017"). The prototype read the last four
// characters, which only works for the second.
export function evaluatedYear(lastEvaluated: string | null): number | null {
  const match = /\b(\d{4})\b/.exec(lastEvaluated ?? "");
  return match ? Number(match[1]) : null;
}

export function defaultVisibleInterpretationCount(rows: readonly ClinVarGermlineSubmission[]): number {
  const recent = rows.filter((r) => (evaluatedYear(r.lastEvaluated) ?? 0) >= RECENT_CUTOFF_YEAR).length;
  return Math.max(3, recent);
}

const CANONICAL_CLASSIFICATION_ORDER = ["Pathogenic", "Likely pathogenic", "Uncertain significance", "Likely benign", "Benign"];
const CANONICAL_BY_LOWER = new Map(CANONICAL_CLASSIFICATION_ORDER.map((c) => [c.toLowerCase(), c]));

// The Submission summary pills: submissions counted by classification,
// ignoring case (submitters don't agree on it). The five ACMG/AMP tiers
// that occur come first, in tier order and canonical casing; any other
// classification ClinVar returned ("Conflicting classifications of
// pathogenicity", "Pathogenic/Likely pathogenic") follows as first seen,
// never folded into a tier it doesn't match
// (GeneralInformationSection.jsx:31-61).
export function submissionSummaryRows(rows: readonly ClinVarGermlineSubmission[]): [label: string, count: number][] {
  const counts = new Map<string, { label: string; count: number }>();
  for (const r of rows) {
    const raw = r.classification || "Not provided";
    const key = raw.toLowerCase();
    const existing = counts.get(key);
    if (existing) existing.count += 1;
    else counts.set(key, { label: CANONICAL_BY_LOWER.get(key) || raw, count: 1 });
  }
  return [
    ...CANONICAL_CLASSIFICATION_ORDER.filter((c) => counts.has(c.toLowerCase())).map(
      (c): [string, number] => [c, counts.get(c.toLowerCase())!.count],
    ),
    ...Array.from(counts.entries())
      .filter(([key]) => !CANONICAL_BY_LOWER.has(key))
      .map(([, v]): [string, number] => [v.label, v.count]),
  ];
}
