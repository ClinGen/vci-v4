// Predicted Effect inputs: the prototype's peDraft (VAS:887-976), one draft
// shared by Predicted Effect, Functional Data and Informative Variants
// (lib/curationDocument.ts: PeDraft, which the document splits into its
// predictedEffect, functional and informative sections). Functional and
// Informative evidence builds on Predicted Effect's variant type, and
// starting over (Start Scoring, a confirmed type switch) clears all three.
//
// Also kept here: a type switch waiting for confirmation, whether the
// Ensembl VEP type suggestion has been applied, and this session's Ensembl
// VEP and Linked Data Hub lookups (like the population slice's gnomAD
// lookup), which Predicted Effect shows and which fill some of its inputs:
// the suggested variant type, and the REVEL prefill for missense. And
// Informative Variants' ClinVar same-codon search, the other variants
// ClinVar has at this variant's codon (shown for reference; nothing is
// filled in from it).
//
// Scores are derived in store/selectors/predictedEffect.ts. Whether Start
// Scoring was clicked (the prototype's isPredictedEffectScoringActive) is
// the status slice's scoringActive, read with
// selectIsPredictedEffectScoringActive; saved snapshots live there too.
// The shared exon-presence answer is the record slice's.
//
// Actions that need other slices' data (the LDH REVEL entry, the variant
// type a confirm names, the codes an edit names) go through the thunks in
// store/predictedEffect.ts, which put it in the payload.
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import {
  emptyPeDraft,
  type CodeOverrideStatus,
  type FunctionalEvidenceRecord,
  type InformativeVariantRecord,
  type PeDraft,
  type PeVariantType,
} from "../../lib/curationDocument";
import type { ClinVarCodonVariant } from "../../lib/clinvarClient";
import type { SuggestedVariantType, TranscriptTableResult } from "../../lib/ensemblClient";
import type { LdhPredictorResult, PredictorEntry } from "../../lib/ldhClient";
import { auditStamp, recordOpened, variantTypeSwitchConfirmed, type AuditStamp } from "../actions";
import { startScoring } from "./status";

export type LookupStatus = "idle" | "loading" | "error" | "success";

// One external source's lookup for the open variant.
export interface ExternalLookup<T> {
  status: LookupStatus;
  // The latest successful result, kept through a failed refetch.
  data: T | null;
  error: string;
  // When data was fetched (ms), shown as "Last queried".
  fetchedAt: number | null;
}

export interface PredictedEffectState {
  draft: PeDraft;
  // A variant type the curator picked while another was set. Nothing
  // changes until they confirm (clearing the draft) or cancel. null =
  // nothing pending.
  pendingVariantType: PeVariantType | null;
  // The Ensembl VEP suggestion fills the type in once per scoring session,
  // so clearing the type afterwards doesn't bring it back (the prototype's
  // variantTypeAutoFillDoneRef, VAS:1006-1022).
  variantTypeAutoFillDone: boolean;
  transcripts: ExternalLookup<TranscriptTableResult>;
  ldh: ExternalLookup<LdhPredictorResult>;
  codonVariants: ExternalLookup<ClinVarCodonVariant[]>;
}

function idleLookup<T>(): ExternalLookup<T> {
  return { status: "idle", data: null, error: "", fetchedAt: null };
}

function freshPredictedEffect(): PredictedEffectState {
  return {
    draft: emptyPeDraft(),
    pendingVariantType: null,
    variantTypeAutoFillDone: false,
    transcripts: idleLookup(),
    ldh: idleLookup(),
    codonVariants: idleLookup(),
  };
}

// The draft's free-text and single-choice fields: any field whose value is
// a plain string. misAaPredictor is left out because changing the tool
// re-reads its version and score (chooseMisAaPredictor in
// store/predictedEffect.ts); variantType has its own actions.
type PlainStringField<T> = { [K in keyof T]: T[K] extends string ? (string extends T[K] ? K : never) : never }[keyof T];
export type PeTextField = Exclude<PlainStringField<PeDraft>, "misAaPredictor">;

// The per-code score / No Data / Not Applicable choices.
export type PeCodeStatusField = "fxnStatus" | "fxnAaStatus" | "fxnSplStatus" | "infStatus" | "infAaStatus" | "infSplStatus";

// Answers that later questions depend on: changing one clears the answers
// below it, so a value chosen under another branch never carries over
// (PredictedEffectSection.jsx:274-278, 327, 336, 546, 555). The other
// fields change alone.
export const PE_DEPENDENT_FIELDS: Partial<Record<PeTextField, readonly PeTextField[]>> = {
  nulNmd: ["nulAltStart", "nulAltStartFunction", "nulProteinImpact"],
  splAssessment: ["splNmd", "splProteinImpact", "splNoFrameshiftProteinImpact", "splLofMechanism", "splSpaAssessment"],
  splNmd: ["splProteinImpact", "splNoFrameshiftProteinImpact", "splLofMechanism", "splSpaAssessment"],
  misSplImpact: ["misSplSubpath", "misSplUpperProteinImpact", "misSplLowerProteinImpact", "misSplLofMechanism", "misSplAssay", "misSplSpaAssessment"],
  misSplSubpath: ["misSplUpperProteinImpact", "misSplLowerProteinImpact", "misSplLofMechanism", "misSplAssay"],
};

// Missense starts from REVEL, with the version and score the Linked Data
// Hub reported, if any (VAS:1018, PredictedEffectSection.jsx:210).
function revelPrefill(revel: PredictorEntry | null): Pick<PeDraft, "misAaPredictor" | "misAaPredictorVersion" | "misAaScore"> {
  return { misAaPredictor: "REVEL", misAaPredictorVersion: revel?.version || "", misAaScore: revel?.score || "" };
}

// A fresh draft for a newly chosen type.
function draftForType(variantType: PeVariantType, revel: PredictorEntry | null): PeDraft {
  return { ...emptyPeDraft(), variantType, ...(variantType === "missense" ? revelPrefill(revel) : {}) };
}

const withStamp = <P,>(payload: P) => ({ payload, meta: auditStamp() });

export interface VariantTypeChosenPayload {
  variantType: PeVariantType;
  revel: PredictorEntry | null;
}

export interface VariantTypeSuggestedPayload {
  variantType: SuggestedVariantType;
  // Where it came from, for the audit entry and the note under the select.
  terms: string[];
  transcriptId: string;
  revel: PredictorEntry | null;
}

export interface MisAaPredictorChangedPayload {
  predictor: string;
  // What the Linked Data Hub reported for that tool ("" when nothing).
  version: string;
  score: string;
}

export interface FunctionalEvidenceEditedPayload {
  entry: FunctionalEvidenceRecord;
  // For the audit entry: what the entry is ("Literature 12345") and the
  // code it counts toward.
  what: string;
  codes: string;
}

export interface InformativeVariantEditedPayload {
  entry: InformativeVariantRecord;
  codes: string;
}

export interface TranscriptsFetchSucceededPayload {
  result: TranscriptTableResult;
  fetchedAt: number;
  // The genomic HGVS queried, for the audit entry.
  genomicHgvs: string;
}

export interface LdhFetchSucceededPayload {
  result: LdhPredictorResult;
  fetchedAt: number;
  // For the audit entry: the CAID queried, and the ClinVar Variation ID LDH
  // supplied when the Allele Registry hadn't (null otherwise).
  caid: string;
  backfilledClinvarId: string | null;
}

export interface CodonVariantsFetchSucceededPayload {
  result: ClinVarCodonVariant[];
  fetchedAt: number;
  // What was searched by, for the audit entry.
  geneSymbol: string;
  proteinChange: string;
}

const predictedEffectSlice = createSlice({
  name: "predictedEffect",
  initialState: freshPredictedEffect(),
  reducers: {
    // The prototype's updatePe, plus clearing dependent answers.
    setPeField(state, action: PayloadAction<{ field: PeTextField; value: string }>) {
      const { field, value } = action.payload;
      state.draft[field] = value;
      for (const dependent of PE_DEPENDENT_FIELDS[field] ?? []) state.draft[dependent] = "";
    },
    setPeCodeStatus(state, action: PayloadAction<{ field: PeCodeStatusField; status: CodeOverrideStatus }>) {
      state.draft[action.payload.field] = action.payload.status;
    },
    // Switching tools takes that tool's version and score from the Linked
    // Data Hub, or blanks them, rather than leaving the previous tool's
    // numbers to be read against the new tool's thresholds
    // (PredictedEffectSection.jsx:486-502).
    misAaPredictorChanged(state, action: PayloadAction<MisAaPredictorChangedPayload>) {
      const { predictor, version, score } = action.payload;
      state.draft.misAaPredictor = predictor;
      state.draft.misAaPredictorVersion = version;
      state.draft.misAaScore = score;
    },

    // --- Variant type
    // The first type chosen (or the same one again): a fresh draft, nothing
    // to confirm since nothing typed under another type is lost.
    variantTypeChosen(state, action: PayloadAction<VariantTypeChosenPayload>) {
      state.draft = draftForType(action.payload.variantType, action.payload.revel);
      state.pendingVariantType = null;
    },
    // A different type while one is set: wait for Confirm or Cancel.
    variantTypeSwitchRequested(state, action: PayloadAction<PeVariantType>) {
      state.pendingVariantType = action.payload;
    },
    variantTypeSwitchCancelled(state) {
      state.pendingVariantType = null;
    },
    // Fills in the type Ensembl VEP's MANE Select consequence suggests,
    // marked unconfirmed (VAS:1011-1020). Audit-logged as "Variant type
    // suggested".
    variantTypeSuggested: {
      reducer(state, action: PayloadAction<VariantTypeSuggestedPayload, string, AuditStamp>) {
        const { variantType, revel } = action.payload;
        state.variantTypeAutoFillDone = true;
        Object.assign(state.draft, {
          variantType,
          variantTypeAutoFilled: true,
          ...(variantType === "missense" ? revelPrefill(revel) : {}),
        });
      },
      prepare: (payload: VariantTypeSuggestedPayload) => withStamp(payload),
    },
    // The curator accepted the suggested type. The payload is the type, for
    // the audit entry ("Variant type confirmed").
    variantTypeConfirmed: {
      reducer(state) {
        state.draft.variantTypeAutoFilled = false;
      },
      prepare: (variantType: PeVariantType) => withStamp(variantType),
    },

    // --- Functional Data evidence
    functionalEvidenceAdded(state, action: PayloadAction<FunctionalEvidenceRecord>) {
      state.draft.functionalEvidence.push(action.payload);
    },
    // Replaced in place by id, so the entry keeps its position and notes
    // tagged to it stay attached. Audit-logged as "Functional evidence
    // edited" (FunctionalDataSection.jsx:140-146).
    functionalEvidenceEdited: {
      reducer(state, action: PayloadAction<FunctionalEvidenceEditedPayload, string, AuditStamp>) {
        const { entry } = action.payload;
        state.draft.functionalEvidence = state.draft.functionalEvidence.map((e) => (e.id === entry.id ? entry : e));
      },
      prepare: (payload: FunctionalEvidenceEditedPayload) => withStamp(payload),
    },
    functionalEvidenceRemoved(state, action: PayloadAction<string>) {
      state.draft.functionalEvidence = state.draft.functionalEvidence.filter((e) => e.id !== action.payload);
    },

    // --- Informative variants
    informativeVariantAdded(state, action: PayloadAction<InformativeVariantRecord>) {
      state.draft.informativeVariants.push(action.payload);
    },
    // Audit-logged as "Informative variant edited"
    // (InformativeVariantsSection.jsx:66-73).
    informativeVariantEdited: {
      reducer(state, action: PayloadAction<InformativeVariantEditedPayload, string, AuditStamp>) {
        const { entry } = action.payload;
        state.draft.informativeVariants = state.draft.informativeVariants.map((v) => (v.id === entry.id ? entry : v));
      },
      prepare: (payload: InformativeVariantEditedPayload) => withStamp(payload),
    },
    informativeVariantRemoved(state, action: PayloadAction<string>) {
      state.draft.informativeVariants = state.draft.informativeVariants.filter((v) => v.id !== action.payload);
    },

    // --- Ensembl VEP transcripts (VAS:475-506)
    transcriptsFetchStarted(state) {
      state.transcripts.status = "loading";
      state.transcripts.error = "";
    },
    // Audit-logged as "Transcript tables fetched via Ensembl VEP". The
    // record slice takes the MANE Select title from it.
    transcriptsFetchSucceeded: {
      reducer(state, action: PayloadAction<TranscriptsFetchSucceededPayload, string, AuditStamp>) {
        const { result, fetchedAt } = action.payload;
        state.transcripts = { status: "success", data: result, error: "", fetchedAt };
      },
      prepare: (payload: TranscriptsFetchSucceededPayload) => withStamp(payload),
    },
    transcriptsFetchFailed(state, action: PayloadAction<string>) {
      state.transcripts.status = "error";
      state.transcripts.error = action.payload;
    },

    // --- Linked Data Hub in silico predictors (VAS:708-738)
    ldhFetchStarted(state) {
      state.ldh.status = "loading";
      state.ldh.error = "";
    },
    // A fresh REVEL score replaces the missense score while REVEL is the
    // chosen tool. Audit-logged as "In silico predictors fetched via
    // ClinGen LDH".
    ldhFetchSucceeded: {
      reducer(state, action: PayloadAction<LdhFetchSucceededPayload, string, AuditStamp>) {
        const { result, fetchedAt } = action.payload;
        state.ldh = { status: "success", data: result, error: "", fetchedAt };
        const revelScore = result.predictors.REVEL?.score;
        if (revelScore && state.draft.variantType === "missense" && state.draft.misAaPredictor === "REVEL") {
          state.draft.misAaScore = revelScore;
        }
      },
      prepare: (payload: LdhFetchSucceededPayload) => withStamp(payload),
    },
    ldhFetchFailed(state, action: PayloadAction<string>) {
      state.ldh.status = "error";
      state.ldh.error = action.payload;
    },

    // --- ClinVar same-codon search (VAS:681-702)
    codonVariantsFetchStarted(state) {
      state.codonVariants.status = "loading";
      state.codonVariants.error = "";
    },
    // Audit-logged as "ClinVar codon search fetched via NCBI E-utilities".
    codonVariantsFetchSucceeded: {
      reducer(state, action: PayloadAction<CodonVariantsFetchSucceededPayload, string, AuditStamp>) {
        const { result, fetchedAt } = action.payload;
        state.codonVariants = { status: "success", data: result, error: "", fetchedAt };
      },
      prepare: (payload: CodonVariantsFetchSucceededPayload) => withStamp(payload),
    },
    codonVariantsFetchFailed(state, action: PayloadAction<string>) {
      state.codonVariants.status = "error";
      state.codonVariants.error = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(recordOpened, () => freshPredictedEffect())
      // Start Scoring opens a fresh draft and a new suggestion session
      // (PredictedEffectSection.jsx:184, VAS:1009).
      .addCase(startScoring, (state, action) => {
        if (action.payload !== "predicted-effect") return;
        state.draft = emptyPeDraft();
        state.pendingVariantType = null;
        state.variantTypeAutoFillDone = false;
      })
      .addCase(variantTypeSwitchConfirmed, (state, action) => {
        state.draft = draftForType(action.payload.to, action.payload.revel);
        state.pendingVariantType = null;
      });
  },
  selectors: {
    selectPeDraft: (state) => state.draft,
    selectVariantType: (state) => state.draft.variantType,
    selectPendingVariantType: (state) => state.pendingVariantType,
    selectVariantTypeAutoFillDone: (state) => state.variantTypeAutoFillDone,
    selectFunctionalEvidence: (state) => state.draft.functionalEvidence,
    selectInformativeVariants: (state) => state.draft.informativeVariants,
    selectTranscriptLookup: (state) => state.transcripts,
    selectLdhLookup: (state) => state.ldh,
    selectCodonVariantsLookup: (state) => state.codonVariants,
  },
});

export const {
  setPeField,
  setPeCodeStatus,
  misAaPredictorChanged,
  variantTypeChosen,
  variantTypeSwitchRequested,
  variantTypeSwitchCancelled,
  variantTypeSuggested,
  variantTypeConfirmed,
  functionalEvidenceAdded,
  functionalEvidenceEdited,
  functionalEvidenceRemoved,
  informativeVariantAdded,
  informativeVariantEdited,
  informativeVariantRemoved,
  transcriptsFetchStarted,
  transcriptsFetchSucceeded,
  transcriptsFetchFailed,
  ldhFetchStarted,
  ldhFetchSucceeded,
  ldhFetchFailed,
  codonVariantsFetchStarted,
  codonVariantsFetchSucceeded,
  codonVariantsFetchFailed,
} = predictedEffectSlice.actions;

export const {
  selectPeDraft,
  selectVariantType,
  selectPendingVariantType,
  selectVariantTypeAutoFillDone,
  selectFunctionalEvidence,
  selectInformativeVariants,
  selectTranscriptLookup,
  selectLdhLookup,
  selectCodonVariantsLookup,
} = predictedEffectSlice.selectors;

export default predictedEffectSlice;
