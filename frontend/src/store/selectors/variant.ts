// The open record's variant identifiers, as the sidebar, header and tabs
// show them (prototype VAS:327-385). Every field is null when unknown, and
// screens show "—" for it.
import { createSelector } from "@reduxjs/toolkit";
import { maneSelectRow, type TranscriptTableResult } from "../../lib/ensemblClient";
import { genomicHgvsToGnomadId } from "../../lib/gnomadClient";
import type { LdhPredictorResult } from "../../lib/ldhClient";
import type { ResolvedVariant } from "../../lib/variantResolver";
import { selectLdhLookup, selectTranscriptLookup } from "../slices/predictedEffect";
import { selectResolvedVariant } from "../slices/record";

export interface DisplayVariant {
  caid: string | null;
  arUrl: string | null;
  clinvarId: string | null;
  clinvarUrl: string | null;
  rsid: string | null;
  dbsnpUrl: string | null;
  genomic38: string | null;
  genomic37: string | null;
  proteinChange: string | null;
  geneSymbol: string | null;
}

// From the Allele Registry lookup, which stays authoritative. Where it has
// no value, ClinVar ID and rsID fall back to the Linked Data Hub's ClinVar
// cross-reference, and protein change and gene to the MANE Select
// transcript from Ensembl VEP (VAS:341-389), so a variant the Registry
// doesn't link to ClinVar still gets them once those lookups answer.
export function displayVariantFrom(
  resolved: ResolvedVariant | null,
  transcripts: TranscriptTableResult | null = null,
  ldh: LdhPredictorResult | null = null,
): DisplayVariant {
  const ldhClinvarId = ldh?.clinvar?.variationId || null;
  const ldhDbsnpId = ldh?.clinvar?.dbsnpId || null;
  // VEP's protein change carries its accession ("NP_000537.3:p.Pro72Arg");
  // ClinVar's preferred name doesn't, so it's dropped to match.
  const maneProteinChange = maneSelectRow(transcripts)?.protein.replace(/^.*:/, "") || null;
  return {
    caid: resolved?.caid || null,
    arUrl: resolved?.arUrl || null,
    clinvarId: resolved?.clinvarId || ldhClinvarId,
    clinvarUrl: resolved?.clinvarUrl || (ldhClinvarId ? `https://www.ncbi.nlm.nih.gov/clinvar/variation/${ldhClinvarId}/` : null),
    rsid: resolved?.rsid || (ldhDbsnpId ? `rs${ldhDbsnpId}` : null),
    dbsnpUrl: resolved?.dbsnpUrl || (ldhDbsnpId ? `https://www.ncbi.nlm.nih.gov/snp/rs${ldhDbsnpId}` : null),
    genomic38: resolved?.genomicHgvsByBuild?.GRCh38 || null,
    genomic37: resolved?.genomicHgvsByBuild?.GRCh37 || null,
    proteinChange: resolved?.proteinChange || maneProteinChange,
    geneSymbol: resolved?.geneSymbol || transcripts?.geneSymbol || null,
  };
}

export const selectDisplayVariant = createSelector(
  [selectResolvedVariant, selectTranscriptLookup, selectLdhLookup],
  (resolved, transcripts, ldh) => displayVariantFrom(resolved, transcripts.data, ldh.data),
);

// The page header's title (VAS:2214-2215): the MANE Select RefSeq
// transcript's full title once transcripts are known (the most legible
// name), else the CAID, else a coordinate-style id.
export function headerTitleFor(variant: DisplayVariant, maneSelectHgvs: string | null = null): string {
  return maneSelectHgvs || variant.caid || genomicHgvsToGnomadId(variant.genomic38) || variant.genomic38 || "No variant loaded";
}

export const selectHeaderTitle = createSelector([selectDisplayVariant, selectTranscriptLookup], (variant, transcripts) =>
  headerTitleFor(variant, transcripts.data?.refSeqTranscripts.find((t) => t.mane)?.communityStandardTitle || null),
);
