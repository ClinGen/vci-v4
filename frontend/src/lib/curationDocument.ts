// The shape a curation serializes to (ported from the prototype's
// app/src/lib/curationDocument.js).
//
// The Redux slices in src/store hold their inputs in this shape, so saving
// later is POST(document) with no translation layer in between.
//
// Nothing here imports React or the scoring library. This module describes
// what a curation *is*; lib/scoring.ts decides what it is *worth*. Keeping
// them apart lets the same scoring code run in the browser and on a server.
//
// The document holds inputs, never computed scores. Scores are derived from
// these values on every render: a stored score goes stale when a
// specification changes, and stored scores make bulk re-scoring impossible.
// A published version record (Phase 5) is the one exception, because it
// freezes computed values on purpose as evidence of what was approved.

export const CURATION_SCHEMA_VERSION = 1;

/* ============================================================
   Canonical serialization.

   JSON.stringify depends on key insertion order, so two documents with the
   same content can stringify differently. Sorting keys makes the output a
   stable identity for the content, which is what dirty-checking needs.
   ============================================================ */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value === null || typeof value !== "object") return value;
  const record = value as Record<string, unknown>;
  return Object.keys(record)
    .sort()
    .reduce<Record<string, unknown>>((out, key) => {
      out[key] = sortKeys(record[key]);
      return out;
    }, {});
}

/* ============================================================
   Population Observations.

   Field names are the document's: popFrq.daft and popHmz.homozygoteCount
   rather than the prototype shell's flat daft/popHmzCount names.
   Form fields are strings, exactly as the inputs hold them.
   ============================================================ */

// Figure 1's >=15x DAFT question (see popFrqClassifiesAlone in
// lib/scoring.ts): "" while unanswered.
export type OtherSourcePlpAnswer = "" | "yes" | "no";

export interface PopFrqInput {
  daft: string;
  daftMethodKey: string;
  vbcFaf: string;
  faSourceOption: string;
  faSourceOther: string;
  qcFlags: string[];
  scoringMode: string;
  overrideValue: string;
  rationale: string;
  comment: string;
  // Only asked when POP_FRQ is -6.0, but kept when it isn't, so the answer
  // survives a DAFT edit that moves the bin and back again.
  otherSourcePlp: OtherSourcePlpAnswer;
  otherSourcePlpNote: string;
}

export interface PopHmzInput {
  homozygoteCount: string;
  hemizygoteCount: string;
  sourceOption: string;
  sourceOther: string;
  scoringMode: string;
  overrideValue: string;
  rationale: string;
  comment: string;
}

// The subset of a gnomAD result worth keeping with the curation (see
// gnomadFetchRecord below).
export interface GnomadFetchRecord {
  provider: "gnomad";
  datasetId: string | null;
  datasetLabel: string | null;
  variantId: string | null;
  fetchedAt: number | null;
  totalAc: number | null;
  totalAn: number | null;
  grpmaxFaf: string | null;
  hasFaf: boolean | null;
  totalHom: number | null;
  totalHemi: number | null;
  regionFlags: string[];
  hasAnyAc0: boolean | null;
}

export interface PopulationSlice {
  popFrq: PopFrqInput;
  popHmz: PopHmzInput;
  // Provenance of the external data the scores were derived from.
  gnomadFetch: GnomadFetchRecord | null;
  // Which fields the curator set by hand (see CURATOR_EDITABLE), so an
  // automated fetch never overwrites a human judgment.
  curatorEdited: string[];
}

export function emptyPopulationSlice(): PopulationSlice {
  return {
    popFrq: {
      daft: "",
      daftMethodKey: "",
      vbcFaf: "",
      faSourceOption: "gnomad",
      faSourceOther: "",
      qcFlags: [],
      scoringMode: "auto",
      overrideValue: "",
      rationale: "",
      comment: "",
      otherSourcePlp: "",
      otherSourcePlpNote: "",
    },
    popHmz: {
      homozygoteCount: "",
      hemizygoteCount: "",
      sourceOption: "gnomad",
      sourceOther: "",
      scoringMode: "auto",
      overrideValue: "",
      rationale: "",
      comment: "",
    },
    gnomadFetch: null,
    curatorEdited: [],
  };
}

/* ============================================================
   Curator edits are sticky.

   Several Population fields have two authors: a gnomAD fetch fills them,
   and a curator may then correct them. The human wins: once a field has
   been edited by hand, no automated write may touch it again, including a
   re-query, a reload, or a not-found result clearing the section.

   Edits are recorded rather than inferred. "Differs from what gnomAD last
   returned" doesn't work: after a re-fetch the baseline moves, so an edit
   that happens to match the new value looks like no edit at all.

   QC flags are tracked per flag (popFrq.qcFlags.segdup), because that's
   the granularity a curator acts at: unticking segdup keeps segdup off
   without freezing lcr.
   ============================================================ */
export const CURATOR_EDITABLE = {
  vbcFaf: "popFrq.vbcFaf",
  scoringMode: "popFrq.scoringMode",
  rationale: "popFrq.rationale",
  homozygoteCount: "popHmz.homozygoteCount",
  hemizygoteCount: "popHmz.hemizygoteCount",
} as const;

export type CuratorEditableKey = (typeof CURATOR_EDITABLE)[keyof typeof CURATOR_EDITABLE];

export const qcFlagEditKey = (flag: string): string => `popFrq.qcFlags.${flag}`;

export interface MergeQcFlagsArgs {
  current: readonly string[] | null | undefined;
  fresh: readonly string[] | null | undefined;
  autoDetectable: readonly string[];
  isEdited: (editKey: string) => boolean;
}

/* Merges a fresh set of auto-detected QC flags into the current selection,
   keeping every flag the curator has touched. The result holds:
     - curator-edited flags, ticked or unticked, exactly as the curator left
       them (a flag they turned off stays off even if gnomAD reports it);
     - flags gnomAD can't detect (the Hail-Table-only ones), always kept;
     - everything else, taken from the fresh fetch. */
export function mergeQcFlags({ current, fresh, autoDetectable, isEdited }: MergeQcFlagsArgs): string[] {
  const kept = (current || []).filter((k) => !autoDetectable.includes(k) || isEdited(qcFlagEditKey(k)));
  const incoming = (fresh || []).filter((k) => !isEdited(qcFlagEditKey(k)));
  return Array.from(new Set([...kept, ...incoming]));
}

// The gnomAD client result fields gnomadFetchRecord reads.
export interface GnomadFetchSource {
  datasetId?: string | null;
  datasetLabel?: string | null;
  variantId?: string | null;
  totalAc?: number | null;
  totalAn?: number | null;
  grpmaxFaf?: string | null;
  hasFaf?: boolean | null;
  totalHom?: number | null;
  totalHemi?: number | null;
  regionFlags?: string[] | null;
  hasAnyAc0?: boolean | null;
}

// The numbers a POP_FRQ/POP_HMZ score derives from, plus which gnomAD
// release they came from and when. Stored rather than re-fetched: gnomAD's
// numbers move between releases, and a curation scored against v4.1.1 must
// keep showing v4.1.1's figures after v4.2 ships.
export function gnomadFetchRecord(
  gnomadData: GnomadFetchSource | null | undefined,
  fetchedAt?: number | null,
): GnomadFetchRecord | null {
  if (!gnomadData) return null;
  return {
    provider: "gnomad",
    datasetId: gnomadData.datasetId ?? null,
    datasetLabel: gnomadData.datasetLabel ?? null,
    variantId: gnomadData.variantId ?? null,
    fetchedAt: fetchedAt ?? null,
    totalAc: gnomadData.totalAc ?? null,
    totalAn: gnomadData.totalAn ?? null,
    grpmaxFaf: gnomadData.grpmaxFaf ?? null,
    hasFaf: gnomadData.hasFaf ?? null,
    totalHom: gnomadData.totalHom ?? null,
    totalHemi: gnomadData.totalHemi ?? null,
    regionFlags: gnomadData.regionFlags ?? [],
    hasAnyAc0: gnomadData.hasAnyAc0 ?? null,
  };
}

// The single source label a summary or export shows. Derived, not stored:
// the document keeps the curator's choice (option + free text), and the
// dataset label comes from whichever fetch is current.
export function resolvedSourceLabel(option: string, other: string, datasetLabel?: string | null): string {
  return option === "other" ? other : datasetLabel || "gnomAD v4.1.1";
}

// What "has Population changed since it was saved?" compares.
// gnomadFetch is left out because it's fetched data, not curator input: a
// re-query must not flip a saved section back to unsaved. curatorEdited is
// left out because it's bookkeeping, and the edit it records already
// changed the value it describes.
export function populationDirtyKey(slice: Pick<PopulationSlice, "popFrq" | "popHmz">): string {
  return canonicalJson({ popFrq: slice.popFrq, popHmz: slice.popHmz });
}

/* ============================================================
   Clinical and Locus.

   Proband observations (each scored for CLN_AFF + CLN_DNV + LOC_PHE +
   LOC_SEG, CLN_UAF, or CLN_ALT, depending on its observation type), the
   record's one case-control study (CLN_CCS, plus de novo cases found in
   the cohort), a Summary comment per aggregated code and the curator's
   ND/NA choices. Field names follow the prototype's proband draft
   (VariantAnalysisShell.jsx emptyProbandDraft) and its flat clnCcs*
   state, without the clnCcs prefix.
   ============================================================ */

// Which codes a proband observation is scored for: affected (CLN_AFF,
// CLN_DNV, LOC_PHE, LOC_SEG), unaffected (CLN_UAF) or alternative cause
// (CLN_ALT).
export type ProbandScoringMode = "affected" | "unaffected" | "alternative";

export interface ProbandSourceDetail {
  pmid: string;
  labName: string;
  databaseName: string;
  otherDescription: string;
}

// One informative relative in the proband's own family (Supplement 5,
// Figure 2).
export interface LocSegObservation {
  id: string;
  label: string;
  optionValue: string;
  penetranceNearComplete: string;
  phaseEstablished: string;
  nonSegregationConfirmed: string;
}

export interface ProbandRecord {
  // "" on a new draft; assigned at first save.
  id: string;
  source: string;
  // Which sub-field applies depends on the source (lib/sourceDetail.ts).
  sourceDetail: ProbandSourceDetail;
  label: string;
  // The disease and inheritance this source reports, which needn't match
  // the record's own.
  curatedDisease: string;
  curatedMoi: string;
  // Stamped at first save and kept on later edits.
  curatedAtMs: number | null;
  curatedBy: string;
  // How many equivalent individuals the record stands for (CLN_AFF only;
  // see probandCount in lib/scoring.ts).
  multipleProbandsEnabled: boolean;
  numberOfProbands: string;
  hpoTags: string[];
  hpoPending: string;
  freeTextPheno: string;
  zygosity: string;
  sex: string;
  ageAtObservation: string;
  countryOfOrigin: string;
  generalComment: string;
  // Only asked when zygosity is "Compound heterozygous".
  compoundHetVariant: { alleleRegistryId: string; classification: string; phase: string };
  clnAff: {
    phenotypicSpecificity: string;
    testingRelevance: string;
    nonGeneticEtiology: string;
    variantsOfInterest: string;
    // Table 2 (biallelic) only.
    secondVariantCategory: string;
    coOccurrenceLikelihood: string;
  };
  clnDnv: {
    deNovoStatus: string;
    parentalConfirmation: string;
    // "coding" | "non-coding" (Supplement 4, Table 3).
    region: string;
    // Only asked for unconfirmed parentage.
    deNovoRate: string;
  };
  locPhe: { diagnosticYield: string; vbcEligible: string };
  locSeg: { observations: LocSegObservation[] };
  clnUaf: {
    phenotypicPenetrance: string;
    // Recessive and X-linked inheritance only (Supplement 4, Table 5).
    secondVariantCategory: string;
    // "yes" | "no": is the individual in the penetrance estimate's age range?
    withinPenetranceAgeRange: string;
  };
  clnAlt: { secondVariantGeneRelationship: string; severityCategory: string };
  // Stamped at every save: the observation type, and the CLN_AFF table
  // (monoallelic or biallelic) the mode of inheritance selected then, so a
  // later inheritance change can flag the proband for review
  // (needsMoiReview in lib/scoring.ts). Absent on a draft.
  scoringMode?: ProbandScoringMode;
  clnTableAtSave?: string;
}

export function emptyProbandDraft(): ProbandRecord {
  return {
    id: "",
    source: "",
    sourceDetail: { pmid: "", labName: "", databaseName: "", otherDescription: "" },
    label: "",
    curatedDisease: "",
    curatedMoi: "",
    curatedAtMs: null,
    curatedBy: "",
    multipleProbandsEnabled: false,
    numberOfProbands: "",
    hpoTags: [],
    hpoPending: "",
    freeTextPheno: "",
    zygosity: "",
    sex: "",
    ageAtObservation: "",
    countryOfOrigin: "",
    generalComment: "",
    compoundHetVariant: { alleleRegistryId: "", classification: "", phase: "" },
    clnAff: {
      phenotypicSpecificity: "",
      testingRelevance: "",
      nonGeneticEtiology: "",
      variantsOfInterest: "",
      secondVariantCategory: "",
      coOccurrenceLikelihood: "",
    },
    clnDnv: { deNovoStatus: "", parentalConfirmation: "", region: "", deNovoRate: "" },
    locPhe: { diagnosticYield: "", vbcEligible: "" },
    locSeg: { observations: [] },
    clnUaf: { phenotypicPenetrance: "", secondVariantCategory: "", withinPenetranceAgeRange: "" },
    clnAlt: { secondVariantGeneRelationship: "", severityCategory: "" },
  };
}

// The case-control form's Manual scoring override (Figure 1's "consult a
// statistician" case, OR <= 5.0) and its de novo cases' Table 3 region and
// rate.
export interface ClnCcsExtraInput {
  scoringMode: string;
  manualValue: string;
  manualRationale: string;
  dnvRegion: string;
  dnvRate: string;
}

export function emptyClnCcsExtra(): ClnCcsExtraInput {
  return { scoringMode: "auto", manualValue: "", manualRationale: "", dnvRegion: "", dnvRate: "" };
}

// The case-control study's own fields, as a Literature entry carries them.
export interface CaseControlFields {
  source: string;
  sourcePmid: string;
  sourcePmidVerifyStatus: string;
  sourceLabName: string;
  sourceDatabaseName: string;
  sourceOtherDescription: string;
  curatedDisease: string;
  curatedMoi: string;
  curatedAtMs: number | null;
  curatedBy: string;
  label: string;
  caseCount: string;
  cohortSize: string;
  oddsRatio: string;
  ciExcludes1: string;
  dnvPhenotypicSpecificity: string;
  dnvStatus: string;
  dnvParentalConfirmation: string;
}

// One per record. The form edits these fields in place (there's no
// separate draft); `saved` turns true at the first Save and is what puts
// the study into the record: until then nothing it holds counts.
export interface CaseControlInput extends CaseControlFields {
  generalComment: string;
  extra: ClnCcsExtraInput;
  saved: boolean;
}

export function emptyCaseControl(): CaseControlInput {
  return {
    source: "",
    sourcePmid: "",
    sourcePmidVerifyStatus: "",
    sourceLabName: "",
    sourceDatabaseName: "",
    sourceOtherDescription: "",
    curatedDisease: "",
    curatedMoi: "",
    curatedAtMs: null,
    curatedBy: "",
    label: "",
    caseCount: "",
    cohortSize: "",
    oddsRatio: "",
    ciExcludes1: "",
    dnvPhenotypicSpecificity: "",
    dnvStatus: "",
    dnvParentalConfirmation: "",
    generalComment: "",
    extra: emptyClnCcsExtra(),
    saved: false,
  };
}

// The aggregated codes with a "Comment for Summary" (CLN_CCS has none: its
// form's general comment covers it).
export const CLINICAL_COMMENT_CODES = ["CLN_UAF", "CLN_ALT", "CLN_AFF", "CLN_DNV", "LOC_PHE", "LOC_SEG"] as const;
export type ClinicalCommentCode = (typeof CLINICAL_COMMENT_CODES)[number];

// A curator's choice for a code: score it, No Data or Not Applicable. A
// choice never clears the inputs behind the score, so switching back to
// "score" restores it.
export type CodeOverrideStatus = "score" | "nd" | "na";

export interface ClinicalSlice {
  savedProbands: ProbandRecord[];
  caseControl: CaseControlInput;
  codeComments: Record<ClinicalCommentCode, string>;
  // Keyed by evidence code; a missing code is "score". Only CLN_AFF and
  // LOC_PHE offer the choice so far (the prototype's pilot).
  evidenceOverrides: Partial<Record<string, CodeOverrideStatus>>;
}

export function emptyClinicalSlice(): ClinicalSlice {
  return {
    savedProbands: [],
    caseControl: emptyCaseControl(),
    codeComments: { CLN_UAF: "", CLN_ALT: "", CLN_AFF: "", CLN_DNV: "", LOC_PHE: "", LOC_SEG: "" },
    evidenceOverrides: {},
  };
}

/* ============================================================
   Literature.

   Sources on the Literature tab that aren't scored in Clinical and Locus:
   sources curated elsewhere, and probands or a case-control study removed
   from Clinical and Locus (removing stops a source counting without
   deleting it). Moving one back restores it as a saved proband or the
   saved case-control study. Sources scored in Clinical and Locus appear
   on the Literature tab too, derived from the clinical section rather
   than stored again.
   ============================================================ */

// Older entries may predate the case-control form's extra fields.
export interface CaseControlLiteratureData extends CaseControlFields {
  extra?: Partial<ClnCcsExtraInput>;
}

interface LiteratureEntryBase {
  id: string;
  source: string;
  generalComment: string;
}

export type LiteratureOnlyEntry =
  | (LiteratureEntryBase & { kind: "proband"; data: ProbandRecord })
  | (LiteratureEntryBase & { kind: "case-control"; data: CaseControlLiteratureData });

export interface LiteratureSlice {
  literatureOnlyEntries: LiteratureOnlyEntry[];
}

export function emptyLiteratureSlice(): LiteratureSlice {
  return { literatureOnlyEntries: [] };
}

/* ============================================================
   Predicted Effect, Functional Data and Informative Variants.

   The three tabs share one working draft in the prototype (the shell's
   peDraft, VariantAnalysisShell.jsx:887-976): Functional and Informative
   evidence builds on Predicted Effect's variant type, and switching the
   type clears all three. The store keeps that draft as one object
   (store/slices/predictedEffect.ts); the document splits it into its
   three sections. Field names are the prototype's.

   Form fields are strings, exactly as the inputs hold them; "" means not
   answered. Option keys and labels live in lib/scoring.ts (ladders,
   SPL_ASSESSMENT_LABEL, LOF_MECHANISM_LABEL, SPA tiers).

   The four per-path exon-relevance fields the prototype used to have
   (nul/spl/misAa/misSplExonRelevance) are gone: the exon-presence answer
   is record-level, shared with Clinical and Locus (the record slice's
   exonPresence), and the scoring functions take it overlaid on the draft.
   ============================================================ */

// The variant types Predicted Effect scores ("" until chosen).
export type PeVariantType = "" | "missense" | "nonsense" | "canonical-splice";

export interface PredictedEffectInput {
  variantType: PeVariantType;
  // True while variantType holds the Ensembl VEP suggestion and the curator
  // hasn't confirmed it. Save Evidence on Predicted Effect, Functional and
  // Informative stays blocked until then. Not part of the dirty key:
  // confirming changes nothing about the evidence.
  variantTypeAutoFilled: boolean;
  // Nonsense (Supplement 8).
  nulNmd: string; // "predicted" | "not-predicted"
  nulAltStart: string; // "none" | "predicted-rescue"
  nulAltStartFunction: string; // predicted-rescue's 5-tier ladder
  nulProteinImpact: string; // not-predicted's 4-tier ladder
  nulLofMechanism: string; // Molecular Mechanism matrix (LOF_MECHANISM_LABEL)
  // Missense (Supplement 6), amino acid pathway (MIS_). Motif bonus isn't
  // a field: it's derived from the informative variants.
  misAaPredictor: string; // MIS_PREDICTOR_THRESHOLDS key; "REVEL" by default
  misAaPredictorVersion: string;
  misAaScore: string;
  // Missense splice pathway (SPL_).
  misSplPredictor: string; // MIS_SPLICE_PREDICTOR_OPTIONS; "SpliceAI" by default
  misSplPredictorVersion: string;
  misSplScore: string;
  misSplImpact: string; // "likely" | "uncertain" | "unlikely"
  misSplSubpath: string; // "yellow" | "upper-orange" | "lower-orange" (likely only)
  misSplUpperProteinImpact: string; // upper-orange's 5-tier scale
  misSplLowerProteinImpact: string; // lower-orange's 7-tier scale (kept apart so a sub-path switch doesn't carry a value over)
  misSplLofMechanism: string;
  misSplAssay: string; // likely sub-paths' splicing assay (boost tiers)
  misSplSpaAssessment: string; // uncertain/unlikely sub-paths' splicing assay (splSpaMode)
  // Canonical splice (Supplement 11).
  splPredictor: string; // "SpliceAI" | "Pangolin" | "Other"
  splPredictorVersion: string;
  splScore: string;
  splAssessment: string; // "likely" | "uncertain" | "unlikely": the analyst's reading of the predictor (no fixed cutoff)
  splNmd: string; // "predicted" | "not-predicted-frameshift" | "not-predicted-no-frameshift"
  splProteinImpact: string; // not-predicted-frameshift's 4-tier scale
  splNoFrameshiftProteinImpact: string; // not-predicted-no-frameshift's 7-tier scale (Figure 10)
  splLofMechanism: string;
  splSpaAssessment: string; // SPL_SPA tier; which table applies depends on splAssessment
  // One comment per step rather than per code: only one prediction code
  // is active at a time for a variant type.
  prdComment: string;
}

// One functional assay or model-organism result (Supplement 20). MAVE and
// literature entries score from the OddsPath tables; model-organism
// entries take the curator's manual points (functionalEvidencePoints in
// lib/scoring.ts). The shape matches scoring's FunctionalEvidenceEntry.
export interface FunctionalEvidenceRecord {
  id: string;
  kind: "literature" | "mave" | "model-organism";
  // Missense only: which pathway the evidence counts toward; "" otherwise.
  pathway: "" | "aa" | "splice";
  source: string;
  sourcePmidVerifyStatus: string;
  assayId: string;
  functionalReadout: string;
  // Absent until answered (the prototype's ""). false scores 0.0 whatever
  // the OddsPath lookup says.
  mechanismConsistent?: boolean;
  numBenignControls: string;
  numPathogenicControls: string;
  resultRange: "" | "pathogenic" | "benign";
  modelOrganism: string;
  manualPoints: string;
  // false: the curator left this entry out of the total (distinct
  // readouts, Supplement 20).
  includeInScore: boolean;
  comment: string;
}

export interface FunctionalInput {
  functionalEvidence: FunctionalEvidenceRecord[];
  // Per code: score it, or the curator's No Data / Not Applicable.
  // fxnStatus is the non-missense code (NUL_FXN, CDS_FXN, SPL_FXN),
  // fxnAaStatus and fxnSplStatus missense's two pathways.
  fxnStatus: CodeOverrideStatus;
  fxnAaStatus: CodeOverrideStatus;
  fxnSplStatus: CodeOverrideStatus;
  fxnComment: string;
}

// Another variant at or near this one whose classification is evidence
// for it (Supplement 19).
export interface InformativeVariantRecord {
  id: string;
  // ClinVar or ClinGen Allele Registry ID.
  variantId: string;
  // "Pathogenic" | "Likely Pathogenic" | "Variant of Uncertain
  // Significance" | "Likely Benign" | "Benign" | "Unknown"; "" for a
  // motif entry, which has none.
  classification: string;
  // Missense only; "" otherwise.
  pathway: "" | "aa" | "splice";
  // Missense amino acid pathway only; "" otherwise.
  aaCategory: "" | "same-codon" | "distinct-aa" | "motif";
}

export interface InformativeInput {
  informativeVariants: InformativeVariantRecord[];
  // Same pattern as the functional statuses.
  infStatus: CodeOverrideStatus;
  infAaStatus: CodeOverrideStatus;
  infSplStatus: CodeOverrideStatus;
  infComment: string;
}

// The prototype's peDraft: all three sections' inputs in one object, the
// shape the missense scoring functions read.
export type PeDraft = PredictedEffectInput & FunctionalInput & InformativeInput;

export function emptyPredictedEffectInput(): PredictedEffectInput {
  return {
    variantType: "",
    variantTypeAutoFilled: false,
    nulNmd: "",
    nulAltStart: "",
    nulAltStartFunction: "",
    nulProteinImpact: "",
    nulLofMechanism: "",
    misAaPredictor: "REVEL",
    misAaPredictorVersion: "",
    misAaScore: "",
    misSplPredictor: "SpliceAI",
    misSplPredictorVersion: "",
    misSplScore: "",
    misSplImpact: "",
    misSplSubpath: "",
    misSplUpperProteinImpact: "",
    misSplLowerProteinImpact: "",
    misSplLofMechanism: "",
    misSplAssay: "",
    misSplSpaAssessment: "",
    splPredictor: "",
    splPredictorVersion: "",
    splScore: "",
    splAssessment: "",
    splNmd: "",
    splProteinImpact: "",
    splNoFrameshiftProteinImpact: "",
    splLofMechanism: "",
    splSpaAssessment: "",
    prdComment: "",
  };
}

export function emptyFunctionalInput(): FunctionalInput {
  return { functionalEvidence: [], fxnStatus: "score", fxnAaStatus: "score", fxnSplStatus: "score", fxnComment: "" };
}

export function emptyInformativeInput(): InformativeInput {
  return { informativeVariants: [], infStatus: "score", infAaStatus: "score", infSplStatus: "score", infComment: "" };
}

export function emptyPeDraft(): PeDraft {
  return { ...emptyPredictedEffectInput(), ...emptyFunctionalInput(), ...emptyInformativeInput() };
}

// The fields each tab's Save Evidence snapshots (the prototype's
// PRD_/FXN_/INF_SNAPSHOT_FIELDS, VAS:1032-1034), so editing a Functional
// comment doesn't make Predicted Effect's evidence unsaved, and vice versa.
export const PRD_SNAPSHOT_FIELDS = [
  "variantType",
  "nulNmd",
  "nulAltStart",
  "nulAltStartFunction",
  "nulProteinImpact",
  "nulLofMechanism",
  "misAaPredictor",
  "misAaPredictorVersion",
  "misAaScore",
  "misSplPredictor",
  "misSplPredictorVersion",
  "misSplScore",
  "misSplImpact",
  "misSplSubpath",
  "misSplUpperProteinImpact",
  "misSplLowerProteinImpact",
  "misSplLofMechanism",
  "misSplAssay",
  "misSplSpaAssessment",
  "splPredictor",
  "splPredictorVersion",
  "splScore",
  "splAssessment",
  "splNmd",
  "splProteinImpact",
  "splNoFrameshiftProteinImpact",
  "splLofMechanism",
  "splSpaAssessment",
  "prdComment",
] as const satisfies readonly (keyof PredictedEffectInput)[];

export const FXN_SNAPSHOT_FIELDS = [
  "functionalEvidence",
  "fxnStatus",
  "fxnAaStatus",
  "fxnSplStatus",
  "fxnComment",
] as const satisfies readonly (keyof FunctionalInput)[];

export const INF_SNAPSHOT_FIELDS = [
  "informativeVariants",
  "infStatus",
  "infAaStatus",
  "infSplStatus",
  "infComment",
] as const satisfies readonly (keyof InformativeInput)[];

function pick<T extends object, K extends keyof T>(source: T, keys: readonly K[]): Pick<T, K> {
  const out = {} as Pick<T, K>;
  for (const key of keys) out[key] = source[key];
  return out;
}

// What "has Predicted Effect changed since it was saved?" compares: its
// own fields, plus the shared exon-presence answer while it changes a
// Predicted Effect score. Pass null for exonPresence when it doesn't (the
// store's selector decides, from the scores), so answering the question
// on Clinical doesn't make Predicted Effect's evidence unsaved.
export function predictedEffectDirtyKey(draft: PredictedEffectInput, exonPresence: string | null): string {
  return canonicalJson({ ...pick(draft, PRD_SNAPSHOT_FIELDS), exonPresence });
}

export function functionalDirtyKey(draft: FunctionalInput): string {
  return canonicalJson(pick(draft, FXN_SNAPSHOT_FIELDS));
}

export function informativeDirtyKey(draft: InformativeInput): string {
  return canonicalJson(pick(draft, INF_SNAPSHOT_FIELDS));
}

// The document's three sections, from the shared draft.
export function peDraftSections(draft: PeDraft): {
  predictedEffect: PredictedEffectInput;
  functional: FunctionalInput;
  informative: InformativeInput;
} {
  return {
    predictedEffect: pick(draft, ["variantTypeAutoFilled", ...PRD_SNAPSHOT_FIELDS]),
    functional: pick(draft, FXN_SNAPSHOT_FIELDS),
    informative: pick(draft, INF_SNAPSHOT_FIELDS),
  };
}

/* ============================================================
   Summary.

   The curator's free-text summary statement, and whether it's saved
   (locked until Edit). The prototype's summaryStatement and
   summaryStatementSaved (VariantAnalysisShell.jsx:126-127). The code
   table and the record total on the Summary tab are derived, not stored.
   ============================================================ */

export interface SummaryInput {
  statement: string;
  statementSaved: boolean;
}

export function emptySummaryInput(): SummaryInput {
  return { statement: "", statementSaved: false };
}

/* ============================================================
   The whole document.
   ============================================================ */

export interface CurationDocument {
  schemaVersion: number;
  // Assigned by whatever persists this. Null means never saved.
  id: string | null;
  // The unit of record is variant + condition + mode of inheritance, not
  // the variant alone: the same variant is curated separately against each
  // disease entity (Supplement 3).
  variant: {
    caid: string | null;
    grch38Hgvs: string | null;
    communityStandardTitle: string | null;
    geneSymbol: string | null;
  };
  condition: { label: string; mondoId: string | null };
  specification: { svcVersion: string; criteriaDocId: string };
  // Selects the scoring tables for POP_HMZ and the CLN codes, so it belongs
  // to the curation rather than to the variant.
  modeOfInheritance: { value: string; otherText: string };
  population: PopulationSlice;
  clinical: ClinicalSlice;
  predictedEffect: PredictedEffectInput;
  functional: FunctionalInput;
  informative: InformativeInput;
  literature: LiteratureSlice;
  summary: SummaryInput;
}

export function emptyCuration(): CurationDocument {
  return {
    schemaVersion: CURATION_SCHEMA_VERSION,
    id: null,
    variant: { caid: null, grch38Hgvs: null, communityStandardTitle: null, geneSymbol: null },
    condition: { label: "", mondoId: null },
    specification: { svcVersion: "4.0", criteriaDocId: "" },
    modeOfInheritance: { value: "", otherText: "" },
    population: emptyPopulationSlice(),
    clinical: emptyClinicalSlice(),
    predictedEffect: emptyPredictedEffectInput(),
    functional: emptyFunctionalInput(),
    informative: emptyInformativeInput(),
    literature: emptyLiteratureSlice(),
    summary: emptySummaryInput(),
  };
}

/* Upgrades a stored document to the current schema version. A no-op at
   version 1; it exists so the first document ever written carries a version
   and passes through a migration path. */
export function migrateCuration(doc: unknown): CurationDocument {
  if (!doc || typeof doc !== "object") return emptyCuration();
  const stored = doc as Partial<CurationDocument>;
  if (stored.schemaVersion === CURATION_SCHEMA_VERSION) return stored as CurationDocument;
  // Future versions: step the document forward one version at a time here.
  return { ...emptyCuration(), ...stored, schemaVersion: CURATION_SCHEMA_VERSION };
}
