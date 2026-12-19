// Demo fixtures: stand-ins for external data until the screens are wired to
// the API (Phase 2). Each fixture has exactly the shape the matching client
// in lib/ returns, so wiring live data means swapping a fixture for a call.
// Keep example data here, not in components.
//
// The demo variant is TP53 c.215C>G (p.Pro72Arg), CA000072.

import type { ClinVarCodonVariant, ClinVarGermlineSubmission, ClinVarSummary } from "./clinvarClient";
import type { TranscriptTableResult, VepResult } from "./ensemblClient";
import type { GnomadVariantData } from "./gnomadClient";
import type { LdhPredictorResult, LdhResponse } from "./ldhClient";
import type { ResolvedVariant } from "./variantResolver";

// The ClinGen Allele Registry's record for CA000072, trimmed to the fields
// lib/variantResolver.ts reads (checked against the live Registry
// 2026-12-18).
export const DEMO_ALLELE_REGISTRY_RECORD: ResolvedVariant["raw"] = {
  "@id": "http://reg.genome.network/allele/CA000072",
  communityStandardTitle: ["NM_000546.6(TP53):c.215C>G (p.Pro72Arg)"],
  externalRecords: {
    ClinVarVariations: [{ variationId: 12351 }],
    ClinVarAlleles: [{ preferredName: "NM_000546.6(TP53):c.215C>G (p.Pro72Arg)" }],
    dbSNP: [{ rs: 1042522 }],
  },
  genomicAlleles: [
    { referenceGenome: "GRCh38", hgvs: ["NC_000017.11:g.7676154G>C"] },
    { referenceGenome: "GRCh37", hgvs: ["NC_000017.10:g.7579472G>C"] },
    { referenceGenome: "NCBI36", hgvs: ["NC_000017.9:g.7520197G>C"] },
  ],
};

// What resolveVariantByCaid("CA000072") returns for the record above
// (demoData.test.ts checks that).
export const DEMO_RESOLVED_VARIANT: ResolvedVariant = {
  caid: "CA000072",
  arUrl: "https://reg.clinicalgenome.org/redmine/projects/registry/genboree_registry/by_caid?caid=CA000072",
  clinvarId: "12351",
  clinvarUrl: "https://www.ncbi.nlm.nih.gov/clinvar/variation/12351/",
  clinvarPreferredName: "NM_000546.6(TP53):c.215C>G (p.Pro72Arg)",
  communityStandardTitle: "NM_000546.6(TP53):c.215C>G (p.Pro72Arg)",
  geneSymbol: "TP53",
  proteinChange: "p.Pro72Arg",
  rsid: "rs1042522",
  dbsnpUrl: "https://www.ncbi.nlm.nih.gov/snp/rs1042522",
  genomicHgvsByBuild: {
    GRCh38: "NC_000017.11:g.7676154G>C",
    GRCh37: "NC_000017.10:g.7579472G>C",
    NCBI36: "NC_000017.9:g.7520197G>C",
  },
  raw: DEMO_ALLELE_REGISTRY_RECORD,
};

// gnomAD v4's answer for the demo variant (17-7676154-G-C) to the query in
// lib/gnomadClient.ts, from the live API 2026-12-18. Trimmed to the
// population entries the client reads: the continental groups and the
// overall XX/XY rows (gnomAD also returns {group}_XX/{group}_XY pairs and,
// for genomes, HGDP and 1000 Genomes groups, which the client skips).
export const DEMO_GNOMAD_RESPONSE: { data: GnomadVariantData["raw"] } = {
  data: {
    variant: {
      variant_id: "17-7676154-G-C",
      rsids: ["rs1042522"],
      flags: [],
      exome: {
        ac: 1046941,
        an: 1461558,
        homozygote_count: 380188,
        hemizygote_count: 0,
        faf95: { popmax: 0.74639068 },
        filters: [],
        flags: [],
        populations: [
          { id: "remaining", ac: 41973, an: 60366, homozygote_count: 14715, hemizygote_count: 0 },
          { id: "amr", ac: 31948, an: 44724, homozygote_count: 11397, hemizygote_count: 0 },
          { id: "fin", ac: 39131, an: 53416, homozygote_count: 14398, hemizygote_count: 0 },
          { id: "mid", ac: 3329, an: 5516, homozygote_count: 1039, hemizygote_count: 0 },
          { id: "nfe", ac: 831482, an: 1111994, homozygote_count: 310945, hemizygote_count: 0 },
          { id: "sas", ac: 43687, an: 86236, homozygote_count: 11333, hemizygote_count: 0 },
          { id: "asj", ac: 18801, an: 26136, homozygote_count: 6739, hemizygote_count: 0 },
          { id: "eas", ac: 24013, an: 39700, homozygote_count: 7266, hemizygote_count: 0 },
          { id: "afr", ac: 12577, an: 33470, homozygote_count: 2356, hemizygote_count: 0 },
          { id: "XX", ac: 530540, an: 734494, homozygote_count: 193796, hemizygote_count: 0 },
          { id: "XY", ac: 516401, an: 727064, homozygote_count: 186392, hemizygote_count: 0 },
        ],
      },
      genome: {
        ac: 95285,
        an: 152024,
        homozygote_count: 31776,
        hemizygote_count: 0,
        faf95: { popmax: 0.7395679900000004 },
        filters: [],
        flags: [],
        populations: [
          { id: "remaining", ac: 1376, an: 2110, homozygote_count: 454, hemizygote_count: 0 },
          { id: "amr", ac: 10669, an: 15252, homozygote_count: 3750, hemizygote_count: 0 },
          { id: "fin", ac: 7782, an: 10578, homozygote_count: 2854, hemizygote_count: 0 },
          { id: "ami", ac: 611, an: 912, homozygote_count: 207, hemizygote_count: 0 },
          { id: "eas", ac: 2971, an: 5162, homozygote_count: 871, hemizygote_count: 0 },
          { id: "mid", ac: 190, an: 294, homozygote_count: 64, hemizygote_count: 0 },
          { id: "sas", ac: 2518, an: 4814, homozygote_count: 668, hemizygote_count: 0 },
          { id: "asj", ac: 2499, an: 3468, homozygote_count: 905, hemizygote_count: 0 },
          { id: "afr", ac: 16028, an: 41460, homozygote_count: 3139, hemizygote_count: 0 },
          { id: "nfe", ac: 50641, an: 67974, homozygote_count: 18864, hemizygote_count: 0 },
          { id: "XX", ac: 48872, an: 77730, homozygote_count: 16394, hemizygote_count: 0 },
          { id: "XY", ac: 46413, an: 74294, homozygote_count: 15382, hemizygote_count: 0 },
        ],
      },
    },
  },
};

// What fetchGnomadVariant("17-7676154-G-C") returns for the response above
// (demoData.test.ts checks that). The Population tab shows it as the
// fetched gnomAD data (store/population.ts).
export const DEMO_GNOMAD_VARIANT: GnomadVariantData = {
  variantId: "17-7676154-G-C",
  datasetId: "gnomad_r4",
  datasetLabel: "gnomAD v4.1.1",
  rsids: ["rs1042522"],
  exomeFilters: "Pass",
  genomeFilters: "Pass",
  exomeAc: 1046941,
  exomeAn: 1461558,
  exomeAf: "0.716318",
  exomeHom: 380188,
  exomeGrpmaxFaf: "7.464e-1",
  genomeAc: 95285,
  genomeAn: 152024,
  genomeAf: "0.626776",
  genomeHom: 31776,
  genomeGrpmaxFaf: "7.396e-1",
  totalAc: 1142226,
  totalAn: 1613582,
  totalAf: "0.707882",
  totalHom: 411964,
  exomeHemi: 0,
  genomeHemi: 0,
  totalHemi: 0,
  grpmaxFaf: "0.74639068",
  hasFaf: true,
  ancestryRows: [
    { group: "Remaining", ac: 43349, an: 62476, hom: 15169, af: "0.693850" },
    { group: "Admixed American", ac: 42617, an: 59976, hom: 15147, af: "0.710568" },
    { group: "European (Finnish)", ac: 46913, an: 63994, hom: 17252, af: "0.733084" },
    { group: "Middle Eastern", ac: 3519, an: 5810, hom: 1103, af: "0.605680" },
    { group: "Non-Finnish European", ac: 882123, an: 1179968, hom: 329809, af: "0.747582" },
    { group: "South Asian", ac: 46205, an: 91050, hom: 12001, af: "0.507468" },
    { group: "Ashkenazi Jewish", ac: 21300, an: 29604, hom: 7644, af: "0.719497" },
    { group: "East Asian", ac: 26984, an: 44862, hom: 8137, af: "0.601489" },
    { group: "African/African-American", ac: 28605, an: 74930, hom: 5495, af: "0.381756" },
    { group: "Amish", ac: 611, an: 912, hom: 207, af: "0.669956" },
  ],
  chrom: "17",
  isXChromosome: false,
  xxTotals: { ac: 579412, an: 812224, homozygote_count: 210190, hemizygote_count: 0, af: "0.713365" },
  xyTotals: { ac: 562814, an: 801358, homozygote_count: 201774, hemizygote_count: 0, af: "0.702325" },
  regionFlags: [],
  autoQcFlags: [],
  exomeAc0: false,
  genomeAc0: false,
  hasAnyAc0: false,
  raw: DEMO_GNOMAD_RESPONSE.data,
};

// ClinVar's esummary document for the demo variant (Variation ID 12351),
// from NCBI E-utilities 2026-12-18, trimmed to the fields
// fetchClinVarSummary in lib/clinvarClient.ts reads.
export const DEMO_CLINVAR_DOCSUM: ClinVarSummary["raw"] = {
  uid: "12351",
  title: "NM_000546.6(TP53):c.215C>G (p.Pro72Arg)",
  germline_classification: {
    description: "Benign",
    review_status: "reviewed by expert panel",
    last_evaluated: "2025/12/05 00:00",
  },
  supporting_submissions: {
    scv: [
      "SCV000611723", "SCV000733710", "SCV002804833", "SCV000187242", "SCV000043503", "SCV000629789", "SCV000086398",
      "SCV000189999", "SCV000292072", "SCV000407071", "SCV001440886", "SCV001974193", "SCV004823832", "SCV000033391",
      "SCV006301172", "SCV007100154", "SCV007113928", "SCV000305114", "SCV000692094", "SCV001905760", "SCV001928733",
      "SCV001957163", "SCV002505076", "SCV002515178", "SCV002582428", "SCV002583090", "SCV002820082", "SCV001940208",
      "SCV005251488", "SCV005094471", "SCV000111071", "SCV006059726", "SCV006311208", "SCV000605416", "SCV007833810",
    ],
  },
};

// What fetchClinVarSummary("12351") returns for the document above
// (demoData.test.ts checks that).
export const DEMO_CLINVAR_SUMMARY: ClinVarSummary = {
  variationId: "12351",
  title: "NM_000546.6(TP53):c.215C>G (p.Pro72Arg)",
  classification: "Benign",
  reviewStatus: "reviewed by expert panel",
  lastEvaluated: "2025/12/05 00:00",
  submissionCount: 35,
  raw: DEMO_CLINVAR_DOCSUM,
};

// Germline submissions for the demo variant, shaped like what
// fetchClinVarGermlineSubmissions("12351") returns: newest evaluation
// first, dates as ClinVar's XML gives them (YYYY-MM-DD), the condition's
// source as its cross-reference database. General Information lists them
// under Germline Interpretations Submitted to ClinVar.
//
// Unlike the fixtures above, these weren't re-fetched: they're the seven
// TP53 example rows General Information used to hard-code, 7 of the 35
// submissions the summary counts (demoData.test.ts checks each accession is
// one of them). No cited PMIDs are recorded, so the Literature tab's ClinVar
// citations search has nothing to offer for the demo variant. The client
// parses ClinVar's XML with DOMParser, which the Node test environment
// lacks, so the fixture can't be checked against the client the way the
// others are; replace it with a real efetch response if that changes.
export const DEMO_CLINVAR_SUBMISSIONS: ClinVarGermlineSubmission[] = [
  {
    classification: "Benign",
    reviewStatus: "criteria provided, single submitter",
    lastEvaluated: "2025-04-01",
    assertionMethod: "Myriad Autosomal Dominant, Autosomal Recessive and X-Linked Classification Criteria (2023)",
    condition: "Li-Fraumeni syndrome 1",
    conditionSource: "OMIM",
    modeOfInheritance: null,
    citedPmids: [],
    submitter: "Myriad Genetics, Inc.",
    accession: "SCV006301172.1",
  },
  {
    classification: "Benign",
    reviewStatus: "criteria provided, single submitter",
    lastEvaluated: "2024-10-03",
    assertionMethod: "ACMG Guidelines, 2015",
    condition: "Li-Fraumeni syndrome",
    conditionSource: "MONDO",
    modeOfInheritance: "Autosomal dominant inheritance",
    citedPmids: [],
    submitter: "All of Us Research Program, National Institutes of Health",
    accession: "SCV004823832.2",
  },
  {
    classification: "Benign",
    reviewStatus: "criteria provided, single submitter",
    lastEvaluated: "2021-12-20",
    assertionMethod: "ACMG Guidelines, 2015",
    condition: null,
    conditionSource: null,
    modeOfInheritance: null,
    citedPmids: [],
    submitter: "Fulgent Genetics, Fulgent Genetics",
    accession: "SCV002804833.1",
  },
  {
    classification: "Benign",
    reviewStatus: "criteria provided, single submitter",
    lastEvaluated: "2021-12-20",
    assertionMethod: "ACMG Guidelines, 2015",
    condition: "not provided",
    conditionSource: "MedGen",
    modeOfInheritance: "Autosomal dominant inheritance",
    citedPmids: [],
    submitter: "Breakthrough Genomics, Breakthrough Genomics",
    accession: "SCV005251488.1",
  },
  {
    classification: "Benign",
    reviewStatus: "criteria provided, single submitter",
    lastEvaluated: "2017-08-18",
    assertionMethod: "ACMG Guidelines, 2015",
    condition: "Li-Fraumeni syndrome 1",
    conditionSource: "OMIM",
    modeOfInheritance: null,
    citedPmids: [],
    submitter: "IntelligenceCG",
    accession: "SCV000611723.1",
  },
  {
    classification: "Benign",
    reviewStatus: "no assertion criteria provided",
    lastEvaluated: "2012-07-13",
    assertionMethod: null,
    condition: "not provided",
    conditionSource: "MedGen",
    modeOfInheritance: null,
    citedPmids: [],
    submitter: "Biesecker Lab/Clinical Genomics Section, National Institutes of Health",
    accession: "SCV000043503.2",
  },
  {
    classification: "Benign",
    reviewStatus: "no assertion criteria provided",
    lastEvaluated: "2009-10-01",
    assertionMethod: null,
    condition: "TP53 POLYMORPHISM",
    conditionSource: "MedGen",
    modeOfInheritance: null,
    citedPmids: [],
    submitter: "OMIM",
    accession: "SCV000033391.6",
  },
];

// ClinVar's answers to the same-codon search fetchClinVarByCodon
// (lib/clinvarClient.ts) runs for the demo variant: the esearch for
// "TP53[gene] AND p.pro72", then the esummary of every hit except the demo
// variant itself (Variation ID 12351). From NCBI E-utilities 2026-12-18,
// trimmed to the fields the client reads.
export const DEMO_CLINVAR_CODON_ESEARCH: { esearchresult: { idlist: string[] } } = {
  esearchresult: {
    idlist: [
      "4071424", "3809677", "3728507", "3460341", "3460311", "3328172", "2585881", "1786573", "864652", "485023",
      "237944", "232750", "185120", "184372", "182953", "165560", "142854", "12351",
    ],
  },
};

export const DEMO_CLINVAR_CODON_ESUMMARY: { result: { uids: string[]; [uid: string]: ClinVarSummary["raw"] | string[] } } = {
  result: {
    uids: [
      "4071424", "3809677", "3728507", "3460341", "3460311", "3328172", "2585881", "1786573", "864652", "485023",
      "237944", "232750", "185120", "184372", "182953", "165560", "142854",
    ],
    "4071424": {
      uid: "4071424",
      title: "NM_000546.6(TP53):c.215_219delinsGCGTA (p.Pro72Arg)",
      germline_classification: { description: "Benign", review_status: "criteria provided, single submitter" },
    },
    "3809677": {
      uid: "3809677",
      title: "NM_000546.6(TP53):c.215_216delinsGA (p.Pro72Arg)",
      germline_classification: { description: "Benign", review_status: "criteria provided, single submitter" },
    },
    "3728507": {
      uid: "3728507",
      title: "NM_000546.6(TP53):c.215_216inv (p.Pro72Arg)",
      germline_classification: { description: "Conflicting classifications of pathogenicity", review_status: "criteria provided, conflicting classifications" },
    },
    "3460341": {
      uid: "3460341",
      title: "NM_000546.6(TP53):c.216C>A (p.Pro72=)",
      germline_classification: { description: "Likely benign", review_status: "criteria provided, single submitter" },
    },
    "3460311": {
      uid: "3460311",
      title: "NM_000546.6(TP53):c.213_215delinsTCG (p.Pro72Arg)",
      germline_classification: { description: "Benign", review_status: "criteria provided, multiple submitters, no conflicts" },
    },
    "3328172": {
      uid: "3328172",
      title: "NM_000546.6(TP53):c.214_215delinsAG (p.Pro72Ser)",
      germline_classification: { description: "Uncertain significance", review_status: "criteria provided, multiple submitters, no conflicts" },
    },
    "2585881": {
      uid: "2585881",
      title: "NM_000546.6(TP53):c.216C>G (p.Pro72=)",
      germline_classification: { description: "Benign/Likely benign", review_status: "criteria provided, multiple submitters, no conflicts" },
    },
    "1786573": {
      uid: "1786573",
      title: "NM_000546.6(TP53):c.214_215inv (p.Pro72Gly)",
      germline_classification: { description: "Uncertain significance", review_status: "criteria provided, single submitter" },
    },
    "864652": {
      uid: "864652",
      title: "NM_000546.6(TP53):c.215C>T (p.Pro72Leu)",
      germline_classification: { description: "Conflicting classifications of pathogenicity", review_status: "criteria provided, conflicting classifications" },
    },
    "485023": {
      uid: "485023",
      title: "NM_000546.6(TP53):c.214C>T (p.Pro72Ser)",
      germline_classification: { description: "Conflicting classifications of pathogenicity", review_status: "criteria provided, conflicting classifications" },
    },
    "237944": {
      uid: "237944",
      title: "NM_000546.6(TP53):c.215_216delinsGT (p.Pro72Arg)",
      germline_classification: { description: "Benign/Likely benign", review_status: "criteria provided, multiple submitters, no conflicts" },
    },
    "232750": {
      uid: "232750",
      title: "NM_000546.6(TP53):c.214C>A (p.Pro72Thr)",
      germline_classification: { description: "Conflicting classifications of pathogenicity", review_status: "criteria provided, conflicting classifications" },
    },
    "185120": {
      uid: "185120",
      title: "NM_000546.6(TP53):c.215C>A (p.Pro72His)",
      germline_classification: { description: "Benign", review_status: "reviewed by expert panel" },
    },
    "184372": {
      uid: "184372",
      title: "NM_000546.6(TP53):c.216C>T (p.Pro72=)",
      germline_classification: { description: "Benign/Likely benign", review_status: "criteria provided, multiple submitters, no conflicts" },
    },
    "182953": {
      uid: "182953",
      title: "NM_000546.6(TP53):c.214_215delinsTG (p.Pro72Cys)",
      germline_classification: { description: "Uncertain significance", review_status: "reviewed by expert panel" },
    },
    "165560": {
      uid: "165560",
      title: "NM_000546.6(TP53):c.215= (p.Pro72=)",
      germline_classification: { description: "Benign", review_status: "criteria provided, single submitter" },
    },
    "142854": {
      uid: "142854",
      title: "NM_000546.6(TP53):c.214C>G (p.Pro72Ala)",
      germline_classification: { description: "Likely benign", review_status: "reviewed by expert panel" },
    },
  },
};

// What fetchClinVarByCodon("TP53", "p.Pro72Arg", "12351") returns for the
// answers above (demoData.test.ts checks that). The Informative Variants
// tab lists them under Identified Variants in Codon.
export const DEMO_CLINVAR_CODON_VARIANTS: ClinVarCodonVariant[] = [
  {
    variationId: "4071424",
    title: "NM_000546.6(TP53):c.215_219delinsGCGTA (p.Pro72Arg)",
    classification: "Benign",
    reviewStatus: "criteria provided, single submitter",
    url: "https://www.ncbi.nlm.nih.gov/clinvar/variation/4071424/",
  },
  {
    variationId: "3809677",
    title: "NM_000546.6(TP53):c.215_216delinsGA (p.Pro72Arg)",
    classification: "Benign",
    reviewStatus: "criteria provided, single submitter",
    url: "https://www.ncbi.nlm.nih.gov/clinvar/variation/3809677/",
  },
  {
    variationId: "3728507",
    title: "NM_000546.6(TP53):c.215_216inv (p.Pro72Arg)",
    classification: "Conflicting classifications of pathogenicity",
    reviewStatus: "criteria provided, conflicting classifications",
    url: "https://www.ncbi.nlm.nih.gov/clinvar/variation/3728507/",
  },
  {
    variationId: "3460341",
    title: "NM_000546.6(TP53):c.216C>A (p.Pro72=)",
    classification: "Likely benign",
    reviewStatus: "criteria provided, single submitter",
    url: "https://www.ncbi.nlm.nih.gov/clinvar/variation/3460341/",
  },
  {
    variationId: "3460311",
    title: "NM_000546.6(TP53):c.213_215delinsTCG (p.Pro72Arg)",
    classification: "Benign",
    reviewStatus: "criteria provided, multiple submitters, no conflicts",
    url: "https://www.ncbi.nlm.nih.gov/clinvar/variation/3460311/",
  },
  {
    variationId: "3328172",
    title: "NM_000546.6(TP53):c.214_215delinsAG (p.Pro72Ser)",
    classification: "Uncertain significance",
    reviewStatus: "criteria provided, multiple submitters, no conflicts",
    url: "https://www.ncbi.nlm.nih.gov/clinvar/variation/3328172/",
  },
  {
    variationId: "2585881",
    title: "NM_000546.6(TP53):c.216C>G (p.Pro72=)",
    classification: "Benign/Likely benign",
    reviewStatus: "criteria provided, multiple submitters, no conflicts",
    url: "https://www.ncbi.nlm.nih.gov/clinvar/variation/2585881/",
  },
  {
    variationId: "1786573",
    title: "NM_000546.6(TP53):c.214_215inv (p.Pro72Gly)",
    classification: "Uncertain significance",
    reviewStatus: "criteria provided, single submitter",
    url: "https://www.ncbi.nlm.nih.gov/clinvar/variation/1786573/",
  },
  {
    variationId: "864652",
    title: "NM_000546.6(TP53):c.215C>T (p.Pro72Leu)",
    classification: "Conflicting classifications of pathogenicity",
    reviewStatus: "criteria provided, conflicting classifications",
    url: "https://www.ncbi.nlm.nih.gov/clinvar/variation/864652/",
  },
  {
    variationId: "485023",
    title: "NM_000546.6(TP53):c.214C>T (p.Pro72Ser)",
    classification: "Conflicting classifications of pathogenicity",
    reviewStatus: "criteria provided, conflicting classifications",
    url: "https://www.ncbi.nlm.nih.gov/clinvar/variation/485023/",
  },
  {
    variationId: "237944",
    title: "NM_000546.6(TP53):c.215_216delinsGT (p.Pro72Arg)",
    classification: "Benign/Likely benign",
    reviewStatus: "criteria provided, multiple submitters, no conflicts",
    url: "https://www.ncbi.nlm.nih.gov/clinvar/variation/237944/",
  },
  {
    variationId: "232750",
    title: "NM_000546.6(TP53):c.214C>A (p.Pro72Thr)",
    classification: "Conflicting classifications of pathogenicity",
    reviewStatus: "criteria provided, conflicting classifications",
    url: "https://www.ncbi.nlm.nih.gov/clinvar/variation/232750/",
  },
  {
    variationId: "185120",
    title: "NM_000546.6(TP53):c.215C>A (p.Pro72His)",
    classification: "Benign",
    reviewStatus: "reviewed by expert panel",
    url: "https://www.ncbi.nlm.nih.gov/clinvar/variation/185120/",
  },
  {
    variationId: "184372",
    title: "NM_000546.6(TP53):c.216C>T (p.Pro72=)",
    classification: "Benign/Likely benign",
    reviewStatus: "criteria provided, multiple submitters, no conflicts",
    url: "https://www.ncbi.nlm.nih.gov/clinvar/variation/184372/",
  },
  {
    variationId: "182953",
    title: "NM_000546.6(TP53):c.214_215delinsTG (p.Pro72Cys)",
    classification: "Uncertain significance",
    reviewStatus: "reviewed by expert panel",
    url: "https://www.ncbi.nlm.nih.gov/clinvar/variation/182953/",
  },
  {
    variationId: "165560",
    title: "NM_000546.6(TP53):c.215= (p.Pro72=)",
    classification: "Benign",
    reviewStatus: "criteria provided, single submitter",
    url: "https://www.ncbi.nlm.nih.gov/clinvar/variation/165560/",
  },
  {
    variationId: "142854",
    title: "NM_000546.6(TP53):c.214C>G (p.Pro72Ala)",
    classification: "Likely benign",
    reviewStatus: "reviewed by expert panel",
    url: "https://www.ncbi.nlm.nih.gov/clinvar/variation/142854/",
  },
];

// Ensembl VEP's answer for the demo variant (NC_000017.11:g.7676154G>C) to
// the query in lib/ensemblClient.ts, from the live API 2026-12-18, trimmed to
// the fields the client reads. All 65 transcript consequences are kept: the
// upstream_gene_variant rows have no coding change, so the client drops them.
export const DEMO_VEP_RESPONSE: VepResult[] = [
  {
    most_severe_consequence: "missense_variant",
    transcript_consequences: [
      { transcript_id: "ENST00000269305", gene_symbol: "TP53", hgvsc: "ENST00000269305.9:c.215C>G", hgvsp: "ENSP00000269305.4:p.Pro72Arg", exon: "4/11", consequence_terms: ["missense_variant"], canonical: 1, mane_select: "NM_000546.6" },
      { transcript_id: "ENST00000359597", gene_symbol: "TP53", hgvsc: "ENST00000359597.8:c.215C>G", hgvsp: "ENSP00000352610.4:p.Pro72Arg", exon: "3/9", consequence_terms: ["missense_variant"] },
      { transcript_id: "ENST00000413465", gene_symbol: "TP53", hgvsc: "ENST00000413465.6:c.215C>G", hgvsp: "ENSP00000410739.2:p.Pro72Arg", exon: "3/7", consequence_terms: ["missense_variant"] },
      { transcript_id: "ENST00000420246", gene_symbol: "TP53", hgvsc: "ENST00000420246.7:c.215C>G", hgvsp: "ENSP00000391127.2:p.Pro72Arg", exon: "4/12", consequence_terms: ["missense_variant"] },
      { transcript_id: "ENST00000445888", gene_symbol: "TP53", hgvsc: "ENST00000445888.7:c.215C>G", hgvsp: "ENSP00000391478.2:p.Pro72Arg", exon: "4/11", consequence_terms: ["missense_variant"] },
      { transcript_id: "ENST00000455263", gene_symbol: "TP53", hgvsc: "ENST00000455263.7:c.215C>G", hgvsp: "ENSP00000398846.2:p.Pro72Arg", exon: "4/12", consequence_terms: ["missense_variant"] },
      { transcript_id: "ENST00000503591", gene_symbol: "TP53", hgvsc: "ENST00000503591.3:c.215C>G", hgvsp: "ENSP00000426252.2:p.Pro72Arg", exon: "5/12", consequence_terms: ["missense_variant"] },
      { transcript_id: "ENST00000504290", gene_symbol: "TP53", consequence_terms: ["upstream_gene_variant"] },
      { transcript_id: "ENST00000504937", gene_symbol: "TP53", consequence_terms: ["upstream_gene_variant"] },
      { transcript_id: "ENST00000505014", gene_symbol: "TP53", hgvsc: "ENST00000505014.5:n.471C>G", exon: "3/5", consequence_terms: ["non_coding_transcript_exon_variant"] },
      { transcript_id: "ENST00000508793", gene_symbol: "TP53", hgvsc: "ENST00000508793.6:c.215C>G", hgvsp: "ENSP00000424104.2:p.Pro72Arg", exon: "4/11", consequence_terms: ["missense_variant"] },
      { transcript_id: "ENST00000509690", gene_symbol: "TP53", hgvsc: "ENST00000509690.6:c.-21-918C>G", intron: "1/7", consequence_terms: ["intron_variant"] },
      { transcript_id: "ENST00000510385", gene_symbol: "TP53", consequence_terms: ["upstream_gene_variant"] },
      { transcript_id: "ENST00000514944", gene_symbol: "TP53", hgvsc: "ENST00000514944.7:c.96+228C>G", intron: "3/9", consequence_terms: ["intron_variant"] },
      { transcript_id: "ENST00000574684", gene_symbol: "TP53", consequence_terms: ["upstream_gene_variant"] },
      { transcript_id: "ENST00000576024", gene_symbol: "TP53", hgvsc: "ENST00000576024.3:c.215C>G", hgvsp: "ENSP00000458393.2:p.Pro72Arg", exon: "4/10", consequence_terms: ["missense_variant"] },
      { transcript_id: "ENST00000604348", gene_symbol: "TP53", hgvsc: "ENST00000604348.7:c.215C>G", hgvsp: "ENSP00000473895.2:p.Pro72Arg", exon: "4/11", consequence_terms: ["missense_variant"] },
      { transcript_id: "ENST00000610292", gene_symbol: "TP53", hgvsc: "ENST00000610292.4:c.98C>G", hgvsp: "ENSP00000478219.1:p.Pro33Arg", exon: "3/10", consequence_terms: ["missense_variant"] },
      { transcript_id: "ENST00000610538", gene_symbol: "TP53", hgvsc: "ENST00000610538.4:c.98C>G", hgvsp: "ENSP00000480868.1:p.Pro33Arg", exon: "4/12", consequence_terms: ["missense_variant"] },
      { transcript_id: "ENST00000610623", gene_symbol: "TP53", consequence_terms: ["upstream_gene_variant"] },
      { transcript_id: "ENST00000618944", gene_symbol: "TP53", consequence_terms: ["upstream_gene_variant"] },
      { transcript_id: "ENST00000619186", gene_symbol: "TP53", consequence_terms: ["upstream_gene_variant"] },
      { transcript_id: "ENST00000619485", gene_symbol: "TP53", hgvsc: "ENST00000619485.4:c.98C>G", hgvsp: "ENSP00000482537.1:p.Pro33Arg", exon: "4/11", consequence_terms: ["missense_variant"] },
      { transcript_id: "ENST00000620739", gene_symbol: "TP53", hgvsc: "ENST00000620739.4:c.98C>G", hgvsp: "ENSP00000481638.1:p.Pro33Arg", exon: "4/11", consequence_terms: ["missense_variant"] },
      { transcript_id: "ENST00000622645", gene_symbol: "TP53", hgvsc: "ENST00000622645.4:c.98C>G", hgvsp: "ENSP00000482222.1:p.Pro33Arg", exon: "4/12", consequence_terms: ["missense_variant"] },
      { transcript_id: "ENST00000635293", gene_symbol: "TP53", hgvsc: "ENST00000635293.1:c.98C>G", hgvsp: "ENSP00000488924.1:p.Pro33Arg", exon: "4/12", consequence_terms: ["missense_variant", "NMD_transcript_variant"] },
      { transcript_id: "ENST00000714356", gene_symbol: "TP53", hgvsc: "ENST00000714356.1:c.98C>G", hgvsp: "ENSP00000519623.1:p.Pro33Arg", exon: "3/10", consequence_terms: ["missense_variant"] },
      { transcript_id: "ENST00000714357", gene_symbol: "TP53", hgvsc: "ENST00000714357.1:c.215C>G", hgvsp: "ENSP00000519624.1:p.Pro72Arg", exon: "4/11", consequence_terms: ["missense_variant"] },
      { transcript_id: "ENST00000714358", gene_symbol: "TP53", hgvsc: "ENST00000714358.1:c.*85C>G", exon: "3/10", consequence_terms: ["3_prime_UTR_variant", "NMD_transcript_variant"] },
      { transcript_id: "ENST00000714359", gene_symbol: "TP53", hgvsc: "ENST00000714359.1:c.215C>G", hgvsp: "ENSP00000519626.1:p.Pro72Arg", exon: "4/11", consequence_terms: ["missense_variant"] },
      { transcript_id: "ENST00000714408", gene_symbol: "TP53", hgvsc: "ENST00000714408.2:c.215C>G", hgvsp: "ENSP00000519678.1:p.Pro72Arg", exon: "4/11", consequence_terms: ["missense_variant"] },
      { transcript_id: "ENST00000714409", gene_symbol: "TP53", hgvsc: "ENST00000714409.2:c.215C>G", hgvsp: "ENSP00000519679.1:p.Pro72Arg", exon: "4/10", consequence_terms: ["missense_variant"] },
      { transcript_id: "ENST00000905353", gene_symbol: "TP53", hgvsc: "ENST00000905353.1:c.215C>G", hgvsp: "ENSP00000575412.1:p.Pro72Arg", exon: "4/11", consequence_terms: ["missense_variant"] },
      { transcript_id: "ENST00000923566", gene_symbol: "TP53", hgvsc: "ENST00000923566.1:c.215C>G", hgvsp: "ENSP00000593625.1:p.Pro72Arg", exon: "4/11", consequence_terms: ["missense_variant"] },
      { transcript_id: "ENST00000923567", gene_symbol: "TP53", hgvsc: "ENST00000923567.2:c.215C>G", hgvsp: "ENSP00000593626.1:p.Pro72Arg", exon: "4/11", consequence_terms: ["missense_variant"] },
      { transcript_id: "ENST00000923568", gene_symbol: "TP53", hgvsc: "ENST00000923568.1:c.215C>G", hgvsp: "ENSP00000593627.1:p.Pro72Arg", exon: "4/11", consequence_terms: ["missense_variant"] },
      { transcript_id: "ENST00000923569", gene_symbol: "TP53", hgvsc: "ENST00000923569.1:c.215C>G", hgvsp: "ENSP00000593628.1:p.Pro72Arg", exon: "3/10", consequence_terms: ["missense_variant"] },
      { transcript_id: "ENST00000949117", gene_symbol: "TP53", hgvsc: "ENST00000949117.2:c.215C>G", hgvsp: "ENSP00000619176.1:p.Pro72Arg", exon: "4/11", consequence_terms: ["missense_variant"] },
      { transcript_id: "ENST00001075976", gene_symbol: "TP53", hgvsc: "ENST00001075976.1:c.215C>G", hgvsp: "ENSP00000745782.1:p.Pro72Arg", exon: "4/12", consequence_terms: ["missense_variant", "NMD_transcript_variant"] },
      { transcript_id: "NM_000546.6", gene_symbol: "TP53", hgvsc: "NM_000546.6:c.215C>G", hgvsp: "NP_000537.3:p.Pro72Arg", exon: "4/11", consequence_terms: ["missense_variant"], canonical: 1, mane_select: "ENST00000269305.9" },
      { transcript_id: "NM_001126112.3", gene_symbol: "TP53", hgvsc: "NM_001126112.3:c.215C>G", hgvsp: "NP_001119584.1:p.Pro72Arg", exon: "4/11", consequence_terms: ["missense_variant"] },
      { transcript_id: "NM_001126113.3", gene_symbol: "TP53", hgvsc: "NM_001126113.3:c.215C>G", hgvsp: "NP_001119585.1:p.Pro72Arg", exon: "4/12", consequence_terms: ["missense_variant"] },
      { transcript_id: "NM_001126114.3", gene_symbol: "TP53", hgvsc: "NM_001126114.3:c.215C>G", hgvsp: "NP_001119586.1:p.Pro72Arg", exon: "4/12", consequence_terms: ["missense_variant"] },
      { transcript_id: "NM_001126115.2", gene_symbol: "TP53", consequence_terms: ["upstream_gene_variant"] },
      { transcript_id: "NM_001126116.2", gene_symbol: "TP53", consequence_terms: ["upstream_gene_variant"] },
      { transcript_id: "NM_001126117.2", gene_symbol: "TP53", consequence_terms: ["upstream_gene_variant"] },
      { transcript_id: "NM_001126118.2", gene_symbol: "TP53", hgvsc: "NM_001126118.2:c.98C>G", hgvsp: "NP_001119590.1:p.Pro33Arg", exon: "3/10", consequence_terms: ["missense_variant"] },
      { transcript_id: "NM_001276695.3", gene_symbol: "TP53", hgvsc: "NM_001276695.3:c.98C>G", hgvsp: "NP_001263624.1:p.Pro33Arg", exon: "4/12", consequence_terms: ["missense_variant"] },
      { transcript_id: "NM_001276696.3", gene_symbol: "TP53", hgvsc: "NM_001276696.3:c.98C>G", hgvsp: "NP_001263625.1:p.Pro33Arg", exon: "4/12", consequence_terms: ["missense_variant"] },
      { transcript_id: "NM_001276697.3", gene_symbol: "TP53", consequence_terms: ["upstream_gene_variant"] },
      { transcript_id: "NM_001276698.3", gene_symbol: "TP53", consequence_terms: ["upstream_gene_variant"] },
      { transcript_id: "NM_001276699.3", gene_symbol: "TP53", consequence_terms: ["upstream_gene_variant"] },
      { transcript_id: "NM_001276760.3", gene_symbol: "TP53", hgvsc: "NM_001276760.3:c.98C>G", hgvsp: "NP_001263689.1:p.Pro33Arg", exon: "4/11", consequence_terms: ["missense_variant"] },
      { transcript_id: "NM_001276761.3", gene_symbol: "TP53", hgvsc: "NM_001276761.3:c.98C>G", hgvsp: "NP_001263690.1:p.Pro33Arg", exon: "4/11", consequence_terms: ["missense_variant"] },
      { transcript_id: "NM_001407262.1", gene_symbol: "TP53", hgvsc: "NM_001407262.1:c.215C>G", hgvsp: "NP_001394191.1:p.Pro72Arg", exon: "5/12", consequence_terms: ["missense_variant"] },
      { transcript_id: "NM_001407263.1", gene_symbol: "TP53", hgvsc: "NM_001407263.1:c.98C>G", hgvsp: "NP_001394192.1:p.Pro33Arg", exon: "5/12", consequence_terms: ["missense_variant"] },
      { transcript_id: "NM_001407264.1", gene_symbol: "TP53", hgvsc: "NM_001407264.1:c.215C>G", hgvsp: "NP_001394193.1:p.Pro72Arg", exon: "4/11", consequence_terms: ["missense_variant"] },
      { transcript_id: "NM_001407265.1", gene_symbol: "TP53", hgvsc: "NM_001407265.1:c.98C>G", hgvsp: "NP_001394194.1:p.Pro33Arg", exon: "4/11", consequence_terms: ["missense_variant"] },
      { transcript_id: "NM_001407266.1", gene_symbol: "TP53", hgvsc: "NM_001407266.1:c.215C>G", hgvsp: "NP_001394195.1:p.Pro72Arg", exon: "4/11", consequence_terms: ["missense_variant"] },
      { transcript_id: "NM_001407267.1", gene_symbol: "TP53", hgvsc: "NM_001407267.1:c.98C>G", hgvsp: "NP_001394196.1:p.Pro33Arg", exon: "4/11", consequence_terms: ["missense_variant"] },
      { transcript_id: "NM_001407268.1", gene_symbol: "TP53", hgvsc: "NM_001407268.1:c.215C>G", hgvsp: "NP_001394197.1:p.Pro72Arg", exon: "4/12", consequence_terms: ["missense_variant"] },
      { transcript_id: "NM_001407269.1", gene_symbol: "TP53", hgvsc: "NM_001407269.1:c.98C>G", hgvsp: "NP_001394198.1:p.Pro33Arg", exon: "4/12", consequence_terms: ["missense_variant"] },
      { transcript_id: "NM_001407270.1", gene_symbol: "TP53", hgvsc: "NM_001407270.1:c.215C>G", hgvsp: "NP_001394199.1:p.Pro72Arg", exon: "4/12", consequence_terms: ["missense_variant"] },
      { transcript_id: "NM_001407271.1", gene_symbol: "TP53", hgvsc: "NM_001407271.1:c.98C>G", hgvsp: "NP_001394200.1:p.Pro33Arg", exon: "4/12", consequence_terms: ["missense_variant"] },
      { transcript_id: "NR_176326.1", gene_symbol: "TP53", hgvsc: "NR_176326.1:n.357C>G", exon: "4/10", consequence_terms: ["non_coding_transcript_exon_variant"] },
    ],
  },
];

// What fetchTranscriptTables("NC_000017.11:g.7676154G>C", "TP53") returns
// for the response above (demoData.test.ts checks that). MANE Select is
// NM_000546.6 / ENST00000269305; its consequence (missense_variant) is what
// Predicted Effect suggests as the variant type (suggestVariantType).
export const DEMO_TRANSCRIPT_TABLES: TranscriptTableResult = {
  ensemblTranscripts: [
    { change: "ENST00000269305.9(TP53):c.215C>G", communityStandardTitle: "ENST00000269305.9(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "ENST00000269305", exon: "4/11", intron: "", protein: "ENSP00000269305.4:p.Pro72Arg", consequence: "missense_variant", mane: true, manePlusClinical: false },
    { change: "ENST00000359597.8(TP53):c.215C>G", communityStandardTitle: "ENST00000359597.8(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "ENST00000359597", exon: "3/9", intron: "", protein: "ENSP00000352610.4:p.Pro72Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000413465.6(TP53):c.215C>G", communityStandardTitle: "ENST00000413465.6(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "ENST00000413465", exon: "3/7", intron: "", protein: "ENSP00000410739.2:p.Pro72Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000420246.7(TP53):c.215C>G", communityStandardTitle: "ENST00000420246.7(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "ENST00000420246", exon: "4/12", intron: "", protein: "ENSP00000391127.2:p.Pro72Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000445888.7(TP53):c.215C>G", communityStandardTitle: "ENST00000445888.7(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "ENST00000445888", exon: "4/11", intron: "", protein: "ENSP00000391478.2:p.Pro72Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000455263.7(TP53):c.215C>G", communityStandardTitle: "ENST00000455263.7(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "ENST00000455263", exon: "4/12", intron: "", protein: "ENSP00000398846.2:p.Pro72Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000503591.3(TP53):c.215C>G", communityStandardTitle: "ENST00000503591.3(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "ENST00000503591", exon: "5/12", intron: "", protein: "ENSP00000426252.2:p.Pro72Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000505014.5(TP53):n.471C>G", communityStandardTitle: "ENST00000505014.5(TP53):n.471C>G", transcriptId: "ENST00000505014", exon: "3/5", intron: "", protein: "", consequence: "non_coding_transcript_exon_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000508793.6(TP53):c.215C>G", communityStandardTitle: "ENST00000508793.6(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "ENST00000508793", exon: "4/11", intron: "", protein: "ENSP00000424104.2:p.Pro72Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000509690.6(TP53):c.-21-918C>G", communityStandardTitle: "ENST00000509690.6(TP53):c.-21-918C>G", transcriptId: "ENST00000509690", exon: "", intron: "1/7", protein: "", consequence: "intron_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000514944.7(TP53):c.96+228C>G", communityStandardTitle: "ENST00000514944.7(TP53):c.96+228C>G", transcriptId: "ENST00000514944", exon: "", intron: "3/9", protein: "", consequence: "intron_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000576024.3(TP53):c.215C>G", communityStandardTitle: "ENST00000576024.3(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "ENST00000576024", exon: "4/10", intron: "", protein: "ENSP00000458393.2:p.Pro72Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000604348.7(TP53):c.215C>G", communityStandardTitle: "ENST00000604348.7(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "ENST00000604348", exon: "4/11", intron: "", protein: "ENSP00000473895.2:p.Pro72Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000610292.4(TP53):c.98C>G", communityStandardTitle: "ENST00000610292.4(TP53):c.98C>G (p.Pro33Arg)", transcriptId: "ENST00000610292", exon: "3/10", intron: "", protein: "ENSP00000478219.1:p.Pro33Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000610538.4(TP53):c.98C>G", communityStandardTitle: "ENST00000610538.4(TP53):c.98C>G (p.Pro33Arg)", transcriptId: "ENST00000610538", exon: "4/12", intron: "", protein: "ENSP00000480868.1:p.Pro33Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000619485.4(TP53):c.98C>G", communityStandardTitle: "ENST00000619485.4(TP53):c.98C>G (p.Pro33Arg)", transcriptId: "ENST00000619485", exon: "4/11", intron: "", protein: "ENSP00000482537.1:p.Pro33Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000620739.4(TP53):c.98C>G", communityStandardTitle: "ENST00000620739.4(TP53):c.98C>G (p.Pro33Arg)", transcriptId: "ENST00000620739", exon: "4/11", intron: "", protein: "ENSP00000481638.1:p.Pro33Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000622645.4(TP53):c.98C>G", communityStandardTitle: "ENST00000622645.4(TP53):c.98C>G (p.Pro33Arg)", transcriptId: "ENST00000622645", exon: "4/12", intron: "", protein: "ENSP00000482222.1:p.Pro33Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000635293.1(TP53):c.98C>G", communityStandardTitle: "ENST00000635293.1(TP53):c.98C>G (p.Pro33Arg)", transcriptId: "ENST00000635293", exon: "4/12", intron: "", protein: "ENSP00000488924.1:p.Pro33Arg", consequence: "missense_variant, NMD_transcript_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000714356.1(TP53):c.98C>G", communityStandardTitle: "ENST00000714356.1(TP53):c.98C>G (p.Pro33Arg)", transcriptId: "ENST00000714356", exon: "3/10", intron: "", protein: "ENSP00000519623.1:p.Pro33Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000714357.1(TP53):c.215C>G", communityStandardTitle: "ENST00000714357.1(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "ENST00000714357", exon: "4/11", intron: "", protein: "ENSP00000519624.1:p.Pro72Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000714358.1(TP53):c.*85C>G", communityStandardTitle: "ENST00000714358.1(TP53):c.*85C>G", transcriptId: "ENST00000714358", exon: "3/10", intron: "", protein: "", consequence: "3_prime_UTR_variant, NMD_transcript_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000714359.1(TP53):c.215C>G", communityStandardTitle: "ENST00000714359.1(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "ENST00000714359", exon: "4/11", intron: "", protein: "ENSP00000519626.1:p.Pro72Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000714408.2(TP53):c.215C>G", communityStandardTitle: "ENST00000714408.2(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "ENST00000714408", exon: "4/11", intron: "", protein: "ENSP00000519678.1:p.Pro72Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000714409.2(TP53):c.215C>G", communityStandardTitle: "ENST00000714409.2(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "ENST00000714409", exon: "4/10", intron: "", protein: "ENSP00000519679.1:p.Pro72Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000905353.1(TP53):c.215C>G", communityStandardTitle: "ENST00000905353.1(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "ENST00000905353", exon: "4/11", intron: "", protein: "ENSP00000575412.1:p.Pro72Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000923566.1(TP53):c.215C>G", communityStandardTitle: "ENST00000923566.1(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "ENST00000923566", exon: "4/11", intron: "", protein: "ENSP00000593625.1:p.Pro72Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000923567.2(TP53):c.215C>G", communityStandardTitle: "ENST00000923567.2(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "ENST00000923567", exon: "4/11", intron: "", protein: "ENSP00000593626.1:p.Pro72Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000923568.1(TP53):c.215C>G", communityStandardTitle: "ENST00000923568.1(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "ENST00000923568", exon: "4/11", intron: "", protein: "ENSP00000593627.1:p.Pro72Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000923569.1(TP53):c.215C>G", communityStandardTitle: "ENST00000923569.1(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "ENST00000923569", exon: "3/10", intron: "", protein: "ENSP00000593628.1:p.Pro72Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "ENST00000949117.2(TP53):c.215C>G", communityStandardTitle: "ENST00000949117.2(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "ENST00000949117", exon: "4/11", intron: "", protein: "ENSP00000619176.1:p.Pro72Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "ENST00001075976.1(TP53):c.215C>G", communityStandardTitle: "ENST00001075976.1(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "ENST00001075976", exon: "4/12", intron: "", protein: "ENSP00000745782.1:p.Pro72Arg", consequence: "missense_variant, NMD_transcript_variant", mane: false, manePlusClinical: false },
  ],
  refSeqTranscripts: [
    { change: "NM_000546.6(TP53):c.215C>G", communityStandardTitle: "NM_000546.6(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "NM_000546.6", exon: "4/11", intron: "", protein: "NP_000537.3:p.Pro72Arg", consequence: "missense_variant", mane: true, manePlusClinical: false },
    { change: "NM_001126112.3(TP53):c.215C>G", communityStandardTitle: "NM_001126112.3(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "NM_001126112.3", exon: "4/11", intron: "", protein: "NP_001119584.1:p.Pro72Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "NM_001126113.3(TP53):c.215C>G", communityStandardTitle: "NM_001126113.3(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "NM_001126113.3", exon: "4/12", intron: "", protein: "NP_001119585.1:p.Pro72Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "NM_001126114.3(TP53):c.215C>G", communityStandardTitle: "NM_001126114.3(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "NM_001126114.3", exon: "4/12", intron: "", protein: "NP_001119586.1:p.Pro72Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "NM_001126118.2(TP53):c.98C>G", communityStandardTitle: "NM_001126118.2(TP53):c.98C>G (p.Pro33Arg)", transcriptId: "NM_001126118.2", exon: "3/10", intron: "", protein: "NP_001119590.1:p.Pro33Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "NM_001276695.3(TP53):c.98C>G", communityStandardTitle: "NM_001276695.3(TP53):c.98C>G (p.Pro33Arg)", transcriptId: "NM_001276695.3", exon: "4/12", intron: "", protein: "NP_001263624.1:p.Pro33Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "NM_001276696.3(TP53):c.98C>G", communityStandardTitle: "NM_001276696.3(TP53):c.98C>G (p.Pro33Arg)", transcriptId: "NM_001276696.3", exon: "4/12", intron: "", protein: "NP_001263625.1:p.Pro33Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "NM_001276760.3(TP53):c.98C>G", communityStandardTitle: "NM_001276760.3(TP53):c.98C>G (p.Pro33Arg)", transcriptId: "NM_001276760.3", exon: "4/11", intron: "", protein: "NP_001263689.1:p.Pro33Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "NM_001276761.3(TP53):c.98C>G", communityStandardTitle: "NM_001276761.3(TP53):c.98C>G (p.Pro33Arg)", transcriptId: "NM_001276761.3", exon: "4/11", intron: "", protein: "NP_001263690.1:p.Pro33Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "NM_001407262.1(TP53):c.215C>G", communityStandardTitle: "NM_001407262.1(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "NM_001407262.1", exon: "5/12", intron: "", protein: "NP_001394191.1:p.Pro72Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "NM_001407263.1(TP53):c.98C>G", communityStandardTitle: "NM_001407263.1(TP53):c.98C>G (p.Pro33Arg)", transcriptId: "NM_001407263.1", exon: "5/12", intron: "", protein: "NP_001394192.1:p.Pro33Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "NM_001407264.1(TP53):c.215C>G", communityStandardTitle: "NM_001407264.1(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "NM_001407264.1", exon: "4/11", intron: "", protein: "NP_001394193.1:p.Pro72Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "NM_001407265.1(TP53):c.98C>G", communityStandardTitle: "NM_001407265.1(TP53):c.98C>G (p.Pro33Arg)", transcriptId: "NM_001407265.1", exon: "4/11", intron: "", protein: "NP_001394194.1:p.Pro33Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "NM_001407266.1(TP53):c.215C>G", communityStandardTitle: "NM_001407266.1(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "NM_001407266.1", exon: "4/11", intron: "", protein: "NP_001394195.1:p.Pro72Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "NM_001407267.1(TP53):c.98C>G", communityStandardTitle: "NM_001407267.1(TP53):c.98C>G (p.Pro33Arg)", transcriptId: "NM_001407267.1", exon: "4/11", intron: "", protein: "NP_001394196.1:p.Pro33Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "NM_001407268.1(TP53):c.215C>G", communityStandardTitle: "NM_001407268.1(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "NM_001407268.1", exon: "4/12", intron: "", protein: "NP_001394197.1:p.Pro72Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "NM_001407269.1(TP53):c.98C>G", communityStandardTitle: "NM_001407269.1(TP53):c.98C>G (p.Pro33Arg)", transcriptId: "NM_001407269.1", exon: "4/12", intron: "", protein: "NP_001394198.1:p.Pro33Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "NM_001407270.1(TP53):c.215C>G", communityStandardTitle: "NM_001407270.1(TP53):c.215C>G (p.Pro72Arg)", transcriptId: "NM_001407270.1", exon: "4/12", intron: "", protein: "NP_001394199.1:p.Pro72Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "NM_001407271.1(TP53):c.98C>G", communityStandardTitle: "NM_001407271.1(TP53):c.98C>G (p.Pro33Arg)", transcriptId: "NM_001407271.1", exon: "4/12", intron: "", protein: "NP_001394200.1:p.Pro33Arg", consequence: "missense_variant", mane: false, manePlusClinical: false },
    { change: "NR_176326.1(TP53):n.357C>G", communityStandardTitle: "NR_176326.1(TP53):n.357C>G", transcriptId: "NR_176326.1", exon: "4/10", intron: "", protein: "", consequence: "non_coding_transcript_exon_variant", mane: false, manePlusClinical: false },
  ],
  geneSymbol: "TP53",
  mostSevereConsequence: "missense_variant",
};

// The ClinGen Linked Data Hub's OpenCRAVAT annotation for the demo variant
// (CA000072), from the live API 2026-12-18, trimmed to the blocks and fields
// lib/ldhClient.ts reads (the live record is about 930 kB).
export const DEMO_LDH_CONTENT: LdhPredictorResult["raw"] = {
  revel: {
    all: [
      ["ENST00000413465", 0.368, 0.68757, "", ""],
      ["ENST00000359597", 0.368, 0.68757, "", ""],
      ["ENST00000269305", 0.368, 0.68757, "", ""],
      ["ENST00000455263", 0.368, 0.68757, "", ""],
      ["ENST00000420246", 0.368, 0.68757, "", ""],
      ["ENST00000445888", 0.368, 0.68757, "", ""],
      ["ENST00000508793", 0.368, 0.68757, "", ""],
      ["ENST00000503591", 0.368, 0.68757, "", ""],
    ],
  },
  alphamissense: { am_pathogenicity: 0.0724, transcript_id: "ENST00000445888.6" },
  bayesdel: { bayesdel_addAF_score: -0.333827 },
  esm1b: { score: -6.805 },
  mutpred2: { score: 0.089 },
  varity_r: { varity_r: 0.08585033 },
  vest: { score: 0.202 },
  cadd: { score: "0.369813" },
  primateai: { primateai_score: 0.400481164455 },
  sift: { score: 0.313 },
  mutationtaster: { score: 1 },
  provean: { score: -0.73 },
  clinvar: {
    id: 12351,
    clinvar_allele_id: "27390",
    dbsnp_id: "1042522",
    sig: "Benign",
    rev_stat: "reviewed by expert panel",
    disease_names: "not specified|Hepatocellular carcinoma|Li-Fraumeni syndrome 1|Adrenocortical carcinoma, hereditary|Glioma susceptibility 1|Bone marrow failure syndrome 5|Bone osteosarcoma|Basal cell carcinoma, susceptibility to, 7|Carcinoma of pancreas|Choroid plexus papilloma|Nasopharyngeal carcinoma|Familial cancer of breast|Colorectal cancer|Hereditary cancer-predisposing syndrome|Lip and oral cavity carcinoma|Hereditary breast ovarian cancer syndrome|Acute myeloid leukemia|not provided|TP53 POLYMORPHISM|Li-Fraumeni syndrome",
  },
  module_versions: {
    revel: { datasource: "v4.3a", version: "2024.07.30" },
    alphamissense: { datasource: null, version: "1.1.1" },
    bayesdel: { datasource: "dbNSFP v4.7a", version: "1.1.0" },
    esm1b: { datasource: "dbNSFP v4.7a", version: "1.1.0" },
    mutpred2: { datasource: "dbNSFPv5.2", version: "1.0.0" },
    varity_r: { datasource: null, version: "1.1.0" },
    vest: { datasource: "v4", version: "4.5.2" },
    cadd: { datasource: "v1.6", version: "1.1.0" },
    primateai: { datasource: "dbNSFPv4.7a", version: "1.0.0" },
    sift: { datasource: "SIFT4G 2016-02-22", version: "1.3.0" },
    mutationtaster: { datasource: "v4.1a", version: "1.1.0" },
    provean: { datasource: "v4.1a", version: "1.1.0" },
  },
};

export const DEMO_LDH_RESPONSE: LdhResponse = { data: { OpenCRAVAT: [{ entContent: DEMO_LDH_CONTENT }] } };

// What fetchInSilicoPredictors("CA000072") returns for the response above
// (demoData.test.ts checks that). Predicted Effect prefills the missense
// amino-acid predictor from its REVEL entry.
export const DEMO_LDH_PREDICTORS: LdhPredictorResult = {
  caid: "CA000072",
  predictors: {
    REVEL: { score: "0.368", transcriptId: null, version: "2024.07.30" },
    AlphaMissense: { score: "0.0724", transcriptId: "ENST00000445888.6", version: "1.1.1" },
    BayesDel: { score: "-0.334", transcriptId: null, version: "1.1.0" },
    ESM1b: { score: "-6.8", transcriptId: null, version: "1.1.0" },
    MutPred2: { score: "0.089", transcriptId: null, version: "1.0.0" },
    VARITY_R: { score: "0.0859", transcriptId: null, version: "1.1.0" },
    VEST4: { score: "0.202", transcriptId: null, version: "4.5.2" },
    CADD: { score: "0.37", transcriptId: null, version: "1.1.0" },
    "PrimateAI-3D": { score: "0.4", transcriptId: null, version: "1.0.0" },
    SIFT: { score: "0.313", transcriptId: null, version: "1.3.0" },
    "Mutation Taster": { score: "1", transcriptId: null, version: "1.1.0" },
    PROVEAN: { score: "-0.73", transcriptId: null, version: "1.1.0" },
  },
  clinvar: {
    variationId: "12351",
    alleleId: "27390",
    dbsnpId: "1042522",
    significance: "Benign",
    reviewStatus: "reviewed by expert panel",
    diseaseNames: "not specified|Hepatocellular carcinoma|Li-Fraumeni syndrome 1|Adrenocortical carcinoma, hereditary|Glioma susceptibility 1|Bone marrow failure syndrome 5|Bone osteosarcoma|Basal cell carcinoma, susceptibility to, 7|Carcinoma of pancreas|Choroid plexus papilloma|Nasopharyngeal carcinoma|Familial cancer of breast|Colorectal cancer|Hereditary cancer-predisposing syndrome|Lip and oral cavity carcinoma|Hereditary breast ovarian cancer syndrome|Acute myeloid leukemia|not provided|TP53 POLYMORPHISM|Li-Fraumeni syndrome",
  },
  raw: DEMO_LDH_CONTENT,
};
