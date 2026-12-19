// Demo content for the Literature tab's "Not yet applied" section
// (ported from the prototype's app/src/lib/demoLiteratureEntries.js).
// The clinical slice starts every record with these entries.
//
// MOCK DATA. None of this is real: the PMIDs are plausible-looking but
// arbitrary, and the phenotypes and counts are invented. It exists so the
// section has something to show: entries otherwise only arrive there by
// removing a proband or case-control study from Clinical and Locus, which
// a fresh record has none of. Replace with real data (sources curated in
// other records) once the API serves it.
//
// The records are curated for cardiomyopathy, as in the prototype. A
// curated disease that doesn't match the record being classified is
// realistic: curatedDisease is per source and independent of the record's
// own disease.
//
// Shape note: each proband's `data` is a complete proband record, because
// moving an entry into Clinical and Locus adds it to the saved probands and
// scores it. demoProband() builds them on emptyProbandDraft(), so a field
// added to the draft can't go missing here.
import { emptyProbandDraft, type LiteratureOnlyEntry, type ProbandRecord } from "./curationDocument";

type ProbandOverrides = Partial<Omit<ProbandRecord, "sourceDetail" | "clnAff" | "clnDnv" | "locPhe" | "clnUaf">> & {
  sourceDetail?: Partial<ProbandRecord["sourceDetail"]>;
  clnAff?: Partial<ProbandRecord["clnAff"]>;
  clnDnv?: Partial<ProbandRecord["clnDnv"]>;
  locPhe?: Partial<ProbandRecord["locPhe"]>;
  clnUaf?: Partial<ProbandRecord["clnUaf"]>;
};

function demoProband(overrides: ProbandOverrides): ProbandRecord {
  const base = emptyProbandDraft();
  return {
    ...base,
    ...overrides,
    sourceDetail: { ...base.sourceDetail, ...overrides.sourceDetail },
    clnAff: { ...base.clnAff, ...overrides.clnAff },
    clnDnv: { ...base.clnDnv, ...overrides.clnDnv },
    locPhe: { ...base.locPhe, ...overrides.locPhe },
    clnUaf: { ...base.clnUaf, ...overrides.clnUaf },
  };
}

// Fixed dates, so the "curated" byline doesn't change on every reload.
const CURATED_AT = Date.parse("2026-02-11T00:00:00Z");
const CURATED_AT_OLDER = Date.parse("2025-11-03T00:00:00Z");

// Two probands share PMID 29374233 on purpose: the Literature tab groups
// records by citation, and the group only appears when one citation
// carries more than one record. The other two are an unaffected carrier
// (CLN_UAF) and a cohort-level case-control study, so the section shows
// each kind of card a curator will meet.
export const DEMO_LITERATURE_ONLY_ENTRIES: readonly LiteratureOnlyEntry[] = [
  {
    id: "demo-lit-1",
    kind: "proband",
    source: "PMID",
    generalComment:
      "Index case of the reported family. Authors note the variant segregated with disease in three affected relatives across two generations.",
    data: demoProband({
      source: "PMID",
      sourceDetail: { pmid: "29374233" },
      label: "Family A, individual II-2",
      curatedDisease: "Hypertrophic cardiomyopathy",
      curatedMoi: "Autosomal dominant",
      curatedAtMs: CURATED_AT,
      curatedBy: "demo.curator",
      scoringMode: "affected",
      hpoTags: ["HP:0001639", "HP:0001712", "HP:0001644"],
      freeTextPheno: "Asymmetric septal hypertrophy with LVOT obstruction; onset in early thirties.",
      zygosity: "Heterozygous",
      sex: "Female",
      ageAtObservation: "31–50 years",
      countryOfOrigin: "Netherlands",
      clnAff: {
        phenotypicSpecificity: "Specific for MDE",
        testingRelevance: "All relevant genes for MDE were tested",
        nonGeneticEtiology: "Unlikely",
        variantsOfInterest: "No additional variants of interest identified",
      },
      clnDnv: { deNovoStatus: "Not de novo" },
      locPhe: { vbcEligible: "yes", diagnosticYield: "Reported cohort yield 38% across 212 probands" },
    }),
  },
  {
    id: "demo-lit-2",
    kind: "proband",
    source: "PMID",
    generalComment: "Affected sibling of the index case, same report. Echocardiography at a younger age than the proband.",
    data: demoProband({
      source: "PMID",
      sourceDetail: { pmid: "29374233" },
      label: "Family A, individual II-4",
      curatedDisease: "Hypertrophic cardiomyopathy",
      curatedMoi: "Autosomal dominant",
      curatedAtMs: CURATED_AT,
      curatedBy: "demo.curator",
      scoringMode: "affected",
      hpoTags: ["HP:0001639"],
      freeTextPheno: "Mild concentric hypertrophy, asymptomatic at ascertainment.",
      zygosity: "Heterozygous",
      sex: "Male",
      ageAtObservation: "18–30 years",
      countryOfOrigin: "Netherlands",
      clnAff: {
        phenotypicSpecificity: "Consistent with MDE",
        testingRelevance: "All relevant genes for MDE were tested",
        nonGeneticEtiology: "Unlikely",
        variantsOfInterest: "No additional variants of interest identified",
      },
      clnDnv: { deNovoStatus: "Not de novo" },
    }),
  },
  {
    id: "demo-lit-3",
    kind: "proband",
    source: "PMID",
    generalComment: "Unaffected obligate carrier reported in a segregation study. Relevant to penetrance rather than to case counting.",
    data: demoProband({
      source: "PMID",
      sourceDetail: { pmid: "31447099" },
      label: "Pedigree 3, individual I-1",
      curatedDisease: "Hypertrophic cardiomyopathy",
      curatedMoi: "Autosomal dominant",
      curatedAtMs: CURATED_AT_OLDER,
      curatedBy: "demo.curator",
      scoringMode: "unaffected",
      hpoTags: [],
      freeTextPheno: "Normal echocardiogram and ECG at age 68; no cardiac symptoms reported.",
      zygosity: "Heterozygous",
      sex: "Male",
      ageAtObservation: ">70 years",
      countryOfOrigin: "United Kingdom",
      clnUaf: { phenotypicPenetrance: "Age-matched penetrance of MDE is near 100%" },
    }),
  },
  {
    id: "demo-lit-4",
    kind: "case-control",
    source: "PMID",
    generalComment: "Cohort-level association study. Not individual-level data, so it scores through CLN_CCS rather than as probands.",
    data: {
      source: "PMID",
      label: "Multi-centre HCM cohort vs. population controls",
      // Chosen so mockAuthorYearFor (lib/sourceDetail.ts) gives it a
      // citation visibly distinct from the two probands above.
      sourcePmid: "34112049",
      sourcePmidVerifyStatus: "verified",
      sourceLabName: "",
      sourceDatabaseName: "",
      sourceOtherDescription: "",
      curatedDisease: "Hypertrophic cardiomyopathy",
      curatedMoi: "Autosomal dominant",
      curatedAtMs: CURATED_AT_OLDER,
      curatedBy: "demo.curator",
      caseCount: "7",
      cohortSize: "2412",
      oddsRatio: "18.4",
      ciExcludes1: "yes",
      dnvPhenotypicSpecificity: "",
      dnvStatus: "",
      dnvParentalConfirmation: "",
    },
  },
];
