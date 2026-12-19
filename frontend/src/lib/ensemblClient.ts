// Client-side fetcher for transcript-level consequences (RefSeq and
// Ensembl) -- built against Ensembl's public VEP REST endpoint, which
// takes a genomic HGVS expression and returns every overlapping
// transcript's exon/intron, coding change, protein change, and
// molecular consequence in one call.
//
// Endpoint: https://rest.ensembl.org/vep/human/hgvs/:hgvs
// Docs: https://rest.ensembl.org/documentation/info/vep_hgvs_get
//
// Query parameters follow the VEP query ClinGen's Linked Data Hub uses
// (merged, canonical, ccds, xref_refseq, tsl). merged=true returns both
// Ensembl (ENST...) and RefSeq (NM_/NR_...) transcripts in one response;
// rows are split into the two tables by transcript ID prefix below.
// mane=1, hgvs=1 and numbers=1 are added on top: numbers=1 is what fills
// each consequence's exon/intron ("4/11"), without it both are null.
//
// Checked against a live response for the demo variant (TP53 c.215C>G,
// lib/demoData.ts) on 2026-12-18: VEP marks MANE Select with mane_select
// (the matching transcript's id in the other set, e.g. "NM_000546.6" on
// ENST00000269305) and a mane: ["MANE_Select"] list, and RefSeq rows carry
// their NM_ id in transcript_id.

import { viaProxy } from "./apiProxyConfig";

const ENSEMBL_VEP_BASE = "https://rest.ensembl.org/vep/human/hgvs";

export class EnsemblFetchError extends Error {
  override name = "EnsemblFetchError";
  constructor(message: string, cause?: unknown) {
    super(message);
    this.cause = cause;
  }
}

// --- VEP response types (the fields this client reads) ---

export interface VepTranscriptConsequence {
  transcript_id?: string;
  gene_symbol?: string;
  hgvsc?: string;
  hgvsp?: string;
  exon?: string;
  intron?: string;
  consequence_terms?: string[];
  canonical?: number;
  mane_select?: boolean | string;
  mane_plus_clinical?: boolean | string;
  flags?: string[];
}

export interface VepResult {
  transcript_consequences?: VepTranscriptConsequence[];
  most_severe_consequence?: string;
}

// --- Output types ---

export interface TranscriptRow {
  // The transcript tables' "Nucleotide Change" column: the coding change
  // in Community Standard Title form without the protein half
  // ("NM_000546.6(TP53):c.215C>G"), since the tables show protein change
  // in a column of its own.
  change: string;
  // The full title ("NM_000546.6(TP53):c.215C>G (p.Pro72Arg)"), used
  // wherever this variant is named by one string (the record's variant
  // title, the page header).
  communityStandardTitle: string;
  transcriptId: string;
  // "4/11". VEP fills exon for exonic consequences and intron for
  // intronic ones, leaving the other blank.
  exon: string;
  intron: string;
  protein: string;
  consequence: string;
  mane: boolean;
  manePlusClinical: boolean;
}

export interface TranscriptTableResult {
  ensemblTranscripts: TranscriptRow[];
  refSeqTranscripts: TranscriptRow[];
  // VEP's own gene symbol (not the fallback passed in), so callers can
  // backfill a gene symbol they didn't have.
  geneSymbol: string | null;
  mostSevereConsequence: string | null;
}

async function fetchVep(hgvs: string): Promise<VepResult> {
  const url = `${ENSEMBL_VEP_BASE}/${encodeURIComponent(hgvs)}?content-type=application/json&merged=true&canonical=true&ccds=true&xref_refseq=true&tsl=true&mane=1&hgvs=1&numbers=1`;
  let response: Response;
  try {
    response = await fetch(viaProxy(url), { headers: { Accept: "application/json" } });
  } catch (err) {
    throw new EnsemblFetchError(
      "Couldn't reach the Ensembl VEP API -- this may be a network/CORS issue rather than a problem with the variant.",
      err,
    );
  }
  if (!response.ok) {
    let detail = "";
    try {
      const body = await response.json();
      detail = body?.error ? ` (${body.error})` : "";
    } catch {
      /* response body wasn't JSON -- fall through with no extra detail */
    }
    throw new EnsemblFetchError(`Ensembl VEP returned an error (HTTP ${response.status})${detail}.`);
  }
  const data: VepResult[] = await response.json();
  if (!Array.isArray(data) || data.length === 0) {
    throw new EnsemblFetchError("Ensembl VEP didn't return any consequences for this HGVS expression.");
  }
  return data[0];
}

// Whether VEP flagged this transcript_consequence as MANE Select. Falls
// back to "canonical" (splitByTranscriptSource) when no row in the
// response carries a MANE flag at all.
function isManeSelect(tc: VepTranscriptConsequence): boolean {
  if (tc.mane_select) return true;
  if (Array.isArray(tc.flags) && tc.flags.includes("mane_select")) return true;
  return false;
}

function isManePlusClinical(tc: VepTranscriptConsequence): boolean {
  if (tc.mane_plus_clinical) return true;
  if (Array.isArray(tc.flags) && tc.flags.includes("mane_plus_clinical")) return true;
  return false;
}

// VEP returns the coding change as a bare "NM_000546.6:c.215C>G" and the
// protein change with its own accession ("NP_000537.3:p.Pro72Arg"). The
// Community Standard Title format the app shows everywhere puts the gene
// symbol inside the transcript half and the accession-free protein change
// in trailing parentheses:
//
//   NM_000546.6(TP53):c.215C>G (p.Pro72Arg)
//
// The ClinGen Allele Registry's communityStandardTitle uses the same shape
// (lib/variantResolver.ts), so a title built from VEP and one from the
// Registry compare equal.
export function toCommunityStandardTitle(
  hgvsc: string | null | undefined,
  gene: string | null | undefined,
  hgvsp: string | null | undefined,
): string | null {
  if (!hgvsc) return null;
  const colonIdx = hgvsc.indexOf(":");
  const withGene = gene && colonIdx !== -1 ? `${hgvsc.slice(0, colonIdx)}(${gene}):${hgvsc.slice(colonIdx + 1)}` : hgvsc;
  const protein = hgvsp ? hgvsp.replace(/^.*:/, "") : "";
  return protein ? `${withGene} (${protein})` : withGene;
}

function normalizeConsequence(
  tc: VepTranscriptConsequence,
  geneSymbolFallback: string | null | undefined,
  hasExplicitMane: boolean,
): TranscriptRow | null {
  const gene = tc.gene_symbol || geneSymbolFallback || "";
  const change = toCommunityStandardTitle(tc.hgvsc, gene, null);
  // No coding or non-coding change to show (upstream/downstream rows).
  if (!change) return null;
  return {
    change,
    communityStandardTitle: toCommunityStandardTitle(tc.hgvsc, gene, tc.hgvsp) ?? change,
    transcriptId: tc.transcript_id || "",
    exon: tc.exon || "",
    intron: tc.intron || "",
    protein: tc.hgvsp || "",
    consequence: (tc.consequence_terms || []).join(", "),
    mane: hasExplicitMane ? isManeSelect(tc) : tc.canonical === 1,
    manePlusClinical: isManePlusClinical(tc),
  };
}

// Splits one VEP result's transcript_consequences into RefSeq vs Ensembl
// rows by transcript ID prefix.
function splitByTranscriptSource(
  vepResult: VepResult,
  geneSymbolFallback: string | null | undefined,
): { refSeq: TranscriptRow[]; ensembl: TranscriptRow[] } {
  const consequences = vepResult?.transcript_consequences || [];
  const refSeq: TranscriptRow[] = [];
  const ensembl: TranscriptRow[] = [];
  const hasExplicitMane = consequences.some((tc) => isManeSelect(tc));

  for (const tc of consequences) {
    const row = normalizeConsequence(tc, geneSymbolFallback, hasExplicitMane);
    if (!row) continue;
    const id = tc.transcript_id || "";
    if (/^(NM_|NR_|XM_|XR_)/.test(id)) {
      refSeq.push(row);
    } else {
      ensembl.push(row);
    }
  }
  return { refSeq, ensembl };
}

// Fetches transcript consequences for one genomic HGVS expression (e.g.
// "NC_000017.11:g.7676154G>C") and splits the result into RefSeq and
// Ensembl transcript tables.
export async function fetchTranscriptTables(
  genomicHgvs: string | null | undefined,
  geneSymbolFallback?: string | null,
): Promise<TranscriptTableResult> {
  const trimmed = (genomicHgvs || "").trim();
  if (!trimmed) throw new EnsemblFetchError("No genomic HGVS to look up transcripts for.");

  const vepResult = await fetchVep(trimmed);
  const { refSeq, ensembl } = splitByTranscriptSource(vepResult, geneSymbolFallback);
  const geneSymbol = (vepResult?.transcript_consequences || []).find((tc) => tc.gene_symbol)?.gene_symbol || null;

  return {
    ensemblTranscripts: ensembl,
    refSeqTranscripts: refSeq,
    geneSymbol,
    mostSevereConsequence: vepResult?.most_severe_consequence || null,
  };
}

// The record's MANE Select row: RefSeq preferred, Ensembl as the second
// choice (prototype VAS:364).
export function maneSelectRow(transcripts: TranscriptTableResult | null | undefined): TranscriptRow | null {
  return transcripts?.refSeqTranscripts?.find((t) => t.mane) || transcripts?.ensemblTranscripts?.find((t) => t.mane) || null;
}

/* ============================================================
   Variant type suggestion for Predicted Effect.

   Maps the MANE Select row's VEP consequence terms (Sequence Ontology)
   onto the three variant types Predicted Effect scores, so the tab can
   fill the type in instead of waiting for the curator to find the field:

     missense_variant                               -> missense
     stop_gained                                    -> nonsense
     splice_donor_variant / splice_acceptor_variant -> canonical-splice
       (SO defines these as the 2 bp at the intron ends, the GT donor /
       AG acceptor dinucleotides, which is the "Canonical Splice (GT
       donor/AG acceptor)" type. splice_region_variant and the
       splice_donor_5th_base / _region terms are outside the canonical
       sites and deliberately not mapped.)

   Other terms that don't name a different type (e.g.
   splice_region_variant alongside missense_variant) are ignored. If the
   terms map to two different types (e.g. stop_gained +
   splice_donor_variant), no type is suggested: that's a curator call.
   It is only ever a suggestion: the store marks it unconfirmed and Save
   Evidence stays blocked until the curator confirms or changes it.

   Returns null when there's no MANE Select row to read; otherwise
   { type, terms, transcriptId }, with type null when the consequence
   isn't one of the supported types or is ambiguous (reason says which).
   ============================================================ */
export type SuggestedVariantType = "missense" | "nonsense" | "canonical-splice";

export type VariantTypeSuggestion =
  | { type: SuggestedVariantType; terms: string[]; transcriptId: string }
  | { type: null; reason: "ambiguous" | "unsupported"; terms: string[]; transcriptId: string };

const CONSEQUENCE_TO_VARIANT_TYPE: Record<string, SuggestedVariantType> = {
  missense_variant: "missense",
  stop_gained: "nonsense",
  splice_donor_variant: "canonical-splice",
  splice_acceptor_variant: "canonical-splice",
};

export function suggestVariantType(transcriptData: TranscriptTableResult | null | undefined): VariantTypeSuggestion | null {
  const row = maneSelectRow(transcriptData);
  if (!row) return null;
  const terms = (row.consequence || "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  const types = [...new Set(terms.map((t) => CONSEQUENCE_TO_VARIANT_TYPE[t]).filter(Boolean))];
  const base = { terms, transcriptId: row.transcriptId };
  if (types.length === 1) return { ...base, type: types[0] };
  return { ...base, type: null, reason: types.length > 1 ? "ambiguous" : "unsupported" };
}
