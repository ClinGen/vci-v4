// Pure helpers for the Literature tab's candidate-papers list --
// record-level (one list per variant, not per source/search), deduped
// by PMID since the same paper can turn up via more than one search.

import { sourceKind } from "./sourceDetail";

// --- Types ---

export type CandidateReviewStatus =
  | "unreviewed"
  | "relevant"
  | "not-relevant"
  | "already-captured"
  | "reference-publication";

export interface CandidateHit {
  pmid: string;
  title: string | null;
  authors: string | null;
  year: string | null;
  journal: string | null;
}

export interface CandidatePaper {
  pmid: string;
  title: string | null;
  authors: string | null;
  year: string | null;
  journal: string | null;
  foundVia: string[];
  reviewStatus: CandidateReviewStatus;
  reviewedBy: string | null;
  reviewedAtMs: number | null;
  note: string;
}

interface ProbandEntry {
  source?: string;
  sourceDetail?: {
    pmid?: string;
  };
}

// A proband entry keeps its PMID in sourceDetail, a case-control entry in
// sourcePmid.
interface LiteratureOnlyEntry {
  data?: {
    sourceDetail?: {
      pmid?: string;
    };
    sourcePmid?: string;
  };
}

export interface CollectKnownPmidsInput {
  savedProbands?: ProbandEntry[];
  clnCcsSaved?: boolean;
  clnCcsSourcePmid?: string;
  literatureOnlyEntries?: LiteratureOnlyEntry[];
}

// Every PMID already on record anywhere in this variant's own curated
// evidence -- so a fresh search result that's already been curated can
// be flagged instead of presented as new. The prototype only counted
// saved probands whose source was "literature", a value the Source select
// never offers ("PMID" is the PMID source), so it never matched them; and
// it missed case-control entries' PMIDs.
export function collectKnownPmids({ savedProbands, clnCcsSaved, clnCcsSourcePmid, literatureOnlyEntries }: CollectKnownPmidsInput): Set<string> {
  const pmids = new Set<string>();
  (savedProbands || []).forEach((p) => {
    if (sourceKind(p.source) === "pmid" && p.sourceDetail?.pmid) pmids.add(String(p.sourceDetail.pmid).trim());
  });
  if (clnCcsSaved && clnCcsSourcePmid) pmids.add(String(clnCcsSourcePmid).trim());
  (literatureOnlyEntries || []).forEach((e) => {
    const pmid = e.data?.sourceDetail?.pmid || e.data?.sourcePmid;
    if (pmid) pmids.add(String(pmid).trim());
  });
  return pmids;
}

// The reference-publication suppression list (PMIDs hidden for every
// curator on every variant) is the store's (store/slices/literature.ts),
// session-only until the API keeps a shared list. The prototype kept it in
// the browser's localStorage.

// Merges a fresh batch of search hits into the existing candidate list.
export function mergeCandidates(
  existing: CandidatePaper[],
  hits: CandidateHit[],
  searchId: string,
  knownPmids: Set<string>,
  referencePublicationPmids?: Set<string>,
): CandidatePaper[] {
  const byPmid = new Map<string, CandidatePaper>(existing.map((c) => [c.pmid, c]));
  hits.forEach((hit) => {
    const already = byPmid.get(hit.pmid);
    if (already) {
      if (!already.foundVia.includes(searchId)) already.foundVia = [...already.foundVia, searchId];
      byPmid.set(hit.pmid, {
        ...already,
        title: hit.title ?? already.title,
        authors: hit.authors ?? already.authors,
        year: hit.year ?? already.year,
        journal: hit.journal ?? already.journal,
      });
    } else {
      byPmid.set(hit.pmid, {
        pmid: hit.pmid,
        title: hit.title,
        authors: hit.authors,
        year: hit.year,
        journal: hit.journal,
        foundVia: [searchId],
        reviewStatus: referencePublicationPmids?.has(hit.pmid)
          ? "reference-publication"
          : knownPmids.has(hit.pmid)
            ? "already-captured"
            : "unreviewed",
        reviewedBy: null,
        reviewedAtMs: null,
        note: "",
      });
    }
  });
  return Array.from(byPmid.values());
}

export interface CandidateReviewOption {
  value: CandidateReviewStatus;
  label: string;
}

export const CANDIDATE_REVIEW_OPTIONS: CandidateReviewOption[] = [
  { value: "unreviewed", label: "Unreviewed" },
  { value: "relevant", label: "Relevant" },
  { value: "not-relevant", label: "Not relevant" },
  { value: "already-captured", label: "Already captured" },
  { value: "reference-publication", label: "Reference publication — do not show" },
];
