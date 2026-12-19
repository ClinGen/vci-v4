// The Literature tab's content (prototype LiteratureSection.jsx): the
// curated sources as phenopacket-style cards (applied in Clinical and
// Locus, or not yet), the context its search links are built from, and
// the candidate papers in display order.
import { createSelector } from "@reduxjs/toolkit";
import type { CaseControlFields, ProbandRecord } from "../../lib/curationDocument";
import { parseGenomicHgvs } from "../../lib/genomeBrowserLinks";
import { collectKnownPmids, type CandidatePaper } from "../../lib/literatureCandidates";
import { buildVariantSearchTerms } from "../../lib/literatureSearch";
import type { LiteratureSearchContext } from "../../lib/literatureSearchRegistry";
import { CLN_AFF_LIKELIHOOD_OPTIONS, CLN_AFF_SECOND_VARIANT_OPTIONS } from "../../lib/referenceData";
import {
  CLN_ALT_GENE_RELATIONSHIP_OPTIONS,
  CLN_ALT_SEVERITY_OPTIONS,
  CLN_UAF_SECOND_VARIANT_OPTIONS,
  LOC_PHE_ELIGIBILITY_OPTIONS,
  locSegOptionLabel,
} from "../../lib/scoring";
import { dataSourceCitation } from "../../lib/sourceDetail";
import { selectCaseControl, selectLiteratureOnlyEntries } from "../slices/clinical";
import { selectLiteratureCandidates } from "../slices/literature";
import { selectVariantHgvs } from "../slices/record";
import { selectClinvarCitedPmids } from "./clinvar";
import { selectSavedProbands } from "./clinical";
import { selectDisplayVariant } from "./variant";

export interface PhenopacketField {
  label: string;
  value: string | number | null | undefined;
}

export type CuratedEntryKind = "proband" | "case-control";

// One card: the first field is its title, the rest its details.
export interface CuratedEntry {
  id: string;
  kind: CuratedEntryKind;
  fields: PhenopacketField[];
  generalComment: string;
  // The citation-style source line ("Kim C, 2019, ID:29374233"); cards
  // with the same one are grouped. Absent until the source's detail is in.
  dataSource?: string;
}

function optionLabel(options: readonly { value: string; label: string }[], value: string): string {
  return options.find((o) => o.value === value)?.label ?? value;
}

function formatCuratedDate(ms: number | null): string | null {
  return ms ? new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : null;
}

// What the curator who entered a proband saw on the proband form: the
// facts recorded for each code its scoring category asks about, never the
// points they led to. Fields without a value stay (shown as "–"), so it's
// clear they were available to fill in (LiteratureSection.jsx:33-139).
export function probandFields(d: ProbandRecord): PhenopacketField[] {
  const { clnAff, clnDnv, locPhe, locSeg, clnUaf, clnAlt } = d;
  const rows: PhenopacketField[] = [
    { label: "Proband Label", value: d.label },
    { label: "Curated Disease", value: d.curatedDisease },
    { label: "Curated Mode of Inheritance", value: d.curatedMoi },
    { label: "Phenotype HPO terms", value: d.hpoTags.join(", ") },
    { label: "Free-text phenotype", value: d.freeTextPheno },
    { label: "Zygosity of variant in proband", value: d.zygosity },
  ];
  if (d.zygosity === "Compound heterozygous") {
    const c = d.compoundHetVariant;
    rows.push(
      { label: "2nd variant: Allele Registry / ClinVar", value: c.alleleRegistryId },
      { label: "2nd variant: Classification", value: c.classification },
      { label: "2nd variant: Phase", value: c.phase },
    );
  }
  rows.push(
    { label: "Proband sex", value: d.sex },
    { label: "Age at observation", value: d.ageAtObservation },
    { label: "Country of origin", value: d.countryOfOrigin },
  );
  if (d.scoringMode === "affected") {
    rows.push(
      { label: "Phenotype consistency", value: clnAff.phenotypicSpecificity },
      { label: "Testing relevance", value: clnAff.testingRelevance },
      { label: "Non-Genetic Etiology", value: clnAff.nonGeneticEtiology },
      { label: "Variants of interest", value: clnAff.variantsOfInterest },
    );
    if (clnAff.secondVariantCategory) {
      rows.push({ label: "Second variant (biallelic)", value: optionLabel(CLN_AFF_SECOND_VARIANT_OPTIONS, clnAff.secondVariantCategory) });
    }
    if (clnAff.coOccurrenceLikelihood) {
      rows.push({ label: "gnomAD co-occurrence likelihood", value: optionLabel(CLN_AFF_LIKELIHOOD_OPTIONS, clnAff.coOccurrenceLikelihood) });
    }
    rows.push({ label: "de novo status", value: clnDnv.deNovoStatus });
    if (clnDnv.deNovoStatus === "Is de novo") {
      rows.push({ label: "Parental confirmation", value: clnDnv.parentalConfirmation });
    }
    if (locPhe.vbcEligible) {
      rows.push({ label: "Diagnostic yield / phenotype specificity data", value: optionLabel(LOC_PHE_ELIGIBILITY_OPTIONS, locPhe.vbcEligible) });
    }
    if (locPhe.diagnosticYield) {
      rows.push({ label: "Diagnostic yield", value: locPhe.diagnosticYield });
    }
    locSeg.observations.forEach((entry, i) => {
      const parts = [locSegOptionLabel(entry.optionValue)];
      if (entry.label) parts.unshift(entry.label);
      if (entry.penetranceNearComplete || entry.phaseEstablished) {
        parts.push(`(penetrance near-complete: ${entry.penetranceNearComplete || "–"}, phase established: ${entry.phaseEstablished || "–"})`);
      }
      if (entry.nonSegregationConfirmed) parts.push(`(confirmed: ${entry.nonSegregationConfirmed})`);
      rows.push({ label: `Segregation observation ${i + 1}`, value: parts.join(" — ") });
    });
  }
  if (d.scoringMode === "unaffected") {
    rows.push({ label: "Phenotypic penetrance (for this MDE)", value: clnUaf.phenotypicPenetrance });
    if (clnUaf.secondVariantCategory) {
      rows.push({ label: "Zygosity / second variant", value: optionLabel(CLN_UAF_SECOND_VARIANT_OPTIONS, clnUaf.secondVariantCategory) });
    }
  }
  if (d.scoringMode === "alternative") {
    if (clnAlt.secondVariantGeneRelationship) {
      rows.push({
        label: "Alternative-cause variant location",
        value: optionLabel(CLN_ALT_GENE_RELATIONSHIP_OPTIONS, clnAlt.secondVariantGeneRelationship),
      });
    }
    if (clnAlt.severityCategory) {
      rows.push({ label: "Phenotype severity vs. alternative cause", value: optionLabel(CLN_ALT_SEVERITY_OPTIONS, clnAlt.severityCategory) });
    }
  }
  if (d.multipleProbandsEnabled) {
    rows.push({ label: "Number of probands", value: d.numberOfProbands });
  }
  rows.push({ label: "Scoring category", value: d.scoringMode });
  rows.push({ label: "Curated by", value: d.curatedBy }, { label: "Date added", value: formatCuratedDate(d.curatedAtMs) });
  return rows;
}

// The case-control study's fields (LiteratureSection.jsx:141-158).
export function caseControlFields(d: CaseControlFields): PhenopacketField[] {
  const rows: PhenopacketField[] = [
    { label: "Label", value: d.label },
    { label: "Curated Disease", value: d.curatedDisease },
    { label: "Curated Mode of Inheritance", value: d.curatedMoi },
    { label: "Unrelated cases with VBC", value: d.caseCount },
    { label: "Total cohort size", value: d.cohortSize },
    { label: "Odds Ratio", value: d.oddsRatio },
    { label: "95% CI excludes 1.0?", value: d.ciExcludes1 === "yes" ? "Yes" : d.ciExcludes1 === "no" ? "No" : d.ciExcludes1 },
    { label: "de novo: Phenotype Consistency", value: d.dnvPhenotypicSpecificity },
    { label: "de novo status", value: d.dnvStatus },
  ];
  if (d.dnvStatus === "Is de novo") {
    rows.push({ label: "Parental confirmation", value: d.dnvParentalConfirmation });
  }
  rows.push({ label: "Curated by", value: d.curatedBy }, { label: "Date added", value: formatCuratedDate(d.curatedAtMs) });
  return rows;
}

function caseControlCitation(d: CaseControlFields): string | undefined {
  return (
    dataSourceCitation(d.source, {
      pmid: d.sourcePmid,
      labName: d.sourceLabName,
      databaseName: d.sourceDatabaseName,
      otherDescription: d.sourceOtherDescription,
    }) ?? undefined
  );
}

function probandEntry(id: string, proband: ProbandRecord, generalComment: string): CuratedEntry {
  return {
    id,
    kind: "proband",
    fields: probandFields(proband),
    generalComment,
    dataSource: dataSourceCitation(proband.source, proband.sourceDetail) ?? undefined,
  };
}

// Everything Clinical and Locus scores: the saved probands, then the
// case-control study once saved.
export const selectAppliedLiteratureEntries = createSelector([selectSavedProbands, selectCaseControl], (probands, caseControl): CuratedEntry[] => [
  ...probands.map((p) => probandEntry(p.id, p, p.generalComment)),
  ...(caseControl.saved
    ? [
        {
          id: "clnccs-active",
          kind: "case-control" as const,
          fields: caseControlFields(caseControl),
          generalComment: caseControl.generalComment,
          dataSource: caseControlCitation(caseControl),
        },
      ]
    : []),
]);

// Sources not scored in Clinical and Locus, each ready to move there.
export const selectNotYetAppliedLiteratureEntries = createSelector([selectLiteratureOnlyEntries], (entries): CuratedEntry[] =>
  entries.map((e) =>
    e.kind === "case-control"
      ? { id: e.id, kind: e.kind, fields: caseControlFields(e.data), generalComment: e.generalComment, dataSource: caseControlCitation(e.data) }
      : probandEntry(e.id, e.data, e.generalComment),
  ),
);

// Every PMID already curated for this variant, scored or not: a candidate
// paper with one of them starts as "Already captured".
export const selectKnownPmids = createSelector(
  [selectSavedProbands, selectCaseControl, selectLiteratureOnlyEntries],
  (savedProbands, caseControl, literatureOnlyEntries): string[] =>
    Array.from(
      collectKnownPmids({ savedProbands, clnCcsSaved: caseControl.saved, clnCcsSourcePmid: caseControl.sourcePmid, literatureOnlyEntries }),
    ),
);

// What every search builds its link or query from: the gene, and several
// notations of the variant (coding change from the title, protein change,
// rsID, GRCh38 position), computed once (LiteratureSection.jsx:295-301).
export const selectLiteratureSearchContext = createSelector(
  [selectDisplayVariant, selectVariantHgvs, selectClinvarCitedPmids],
  (variant, variantHgvs, clinvarCitedPmids): LiteratureSearchContext => ({
    geneSymbol: variant.geneSymbol,
    terms: buildVariantSearchTerms({
      codingChange: variantHgvs,
      proteinChange: variant.proteinChange,
      rsid: variant.rsid,
      genomicPosition: parseGenomicHgvs(variant.genomic38)?.position,
    }),
    proteinChange: variant.proteinChange,
    rsid: variant.rsid,
    clinvarCitedPmids,
  }),
);

// Newest first by publication year; papers without a year go last rather
// than counting as newest or oldest (LiteratureSection.jsx:452-464).
export function byYearDesc(a: CandidatePaper, b: CandidatePaper): number {
  const ay = parseInt(a.year ?? "", 10);
  const by = parseInt(b.year ?? "", 10);
  if (isNaN(ay) && isNaN(by)) return 0;
  if (isNaN(ay)) return 1;
  if (isNaN(by)) return -1;
  return by - ay;
}

export interface CandidateLists {
  // The Candidate Papers list.
  visible: CandidatePaper[];
  // Reference publications, tucked away at the bottom.
  hiddenReferencePublications: CandidatePaper[];
}

export const selectCandidateLists = createSelector([selectLiteratureCandidates], (candidates): CandidateLists => ({
  visible: candidates.filter((c) => c.reviewStatus !== "reference-publication").sort(byYearDesc),
  hiddenReferencePublications: candidates.filter((c) => c.reviewStatus === "reference-publication").sort(byYearDesc),
}));
