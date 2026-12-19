// Predicted Effect's multi-step actions: its two external lookups and
// Informative Variants' ClinVar same-codon search, Start Scoring, the
// variant type (choose, switch, suggest, confirm), the missense predictor
// switch, and the audit-logged edits of Functional and Informative
// entries. Each reads what it needs from the store and puts it in the
// payload, so the reducers stay pure (slices/predictedEffect.ts).
//
// The lookups (prototype VAS:475-506, 681-702, 708-738) run when a record
// opens (openRecord) and again from the External Data Sources panel's
// retry. Until Phase 2 wires our API they answer from lib/demoData.ts: the
// demo variant gets its real Ensembl VEP transcripts, Linked Data Hub
// predictors and ClinVar same-codon variants, any other variant an error
// saying live data isn't connected. The outcome goes through the actions
// a live lookup will dispatch, so what a result fills in already works as
// it will with live data. Wiring live data replaces the demo branch with a
// call to fetchTranscriptTables(genomic38, geneSymbol)
// (lib/ensemblClient.ts), fetchInSilicoPredictors(caid) (lib/ldhClient.ts)
// or fetchClinVarByCodon(geneSymbol, proteinChange, clinvarId)
// (lib/clinvarClient.ts), dispatching the failure action with the error's
// message.
import type { FunctionalEvidenceRecord, InformativeVariantRecord, PeVariantType } from "../lib/curationDocument";
import { DEMO_CLINVAR_CODON_VARIANTS, DEMO_LDH_PREDICTORS, DEMO_RESOLVED_VARIANT, DEMO_TRANSCRIPT_TABLES } from "../lib/demoData";
import type { PredictorEntry } from "../lib/ldhClient";
import { variantTypeSwitchConfirmed } from "./actions";
import { fetchClinvarOnceKnown } from "./generalInformation";
import type { AppThunk, RootState } from "./index";
import { selectIsPredictedEffectScoringActive, selectPredictedEffectScores, selectVariantTypeSuggestion } from "./selectors/predictedEffect";
import { selectDisplayVariant } from "./selectors/variant";
import {
  codonVariantsFetchFailed,
  codonVariantsFetchStarted,
  codonVariantsFetchSucceeded,
  functionalEvidenceEdited,
  informativeVariantEdited,
  ldhFetchFailed,
  ldhFetchStarted,
  ldhFetchSucceeded,
  misAaPredictorChanged,
  transcriptsFetchFailed,
  transcriptsFetchStarted,
  transcriptsFetchSucceeded,
  variantTypeChosen,
  variantTypeConfirmed,
  variantTypeSuggested,
  variantTypeSwitchRequested,
} from "./slices/predictedEffect";
import { selectResolvedVariant } from "./slices/record";
import { startScoring } from "./slices/status";

export const TRANSCRIPTS_NOT_CONNECTED =
  `Live Ensembl VEP data isn't connected yet: only the demo variant (${DEMO_RESOLVED_VARIANT.caid}) has transcript data until the app queries Ensembl through our API.`;
export const LDH_NOT_CONNECTED =
  `Live Linked Data Hub data isn't connected yet: only the demo variant (${DEMO_RESOLVED_VARIANT.caid}) has predictor data until the app queries LDH through our API.`;
export const CODON_VARIANTS_NOT_CONNECTED =
  `Live ClinVar data isn't connected yet: only the demo variant (${DEMO_RESOLVED_VARIANT.geneSymbol} ${DEMO_RESOLVED_VARIANT.proteinChange}) has same-codon variants until the app queries ClinVar through our API.`;

// The REVEL entry the Linked Data Hub reported, which prefills missense.
function revelFrom(state: RootState): PredictorEntry | null {
  return state.predictedEffect.ldh.data?.predictors.REVEL ?? null;
}

// --- Lookups

export function fetchTranscripts(): AppThunk {
  return (dispatch, getState) => {
    const { genomic38 } = selectDisplayVariant(getState());
    dispatch(transcriptsFetchStarted());
    // The client's own message for a variant without GRCh38 coordinates.
    if (!genomic38) {
      dispatch(transcriptsFetchFailed("No genomic HGVS to look up transcripts for."));
      return;
    }
    if (genomic38 === DEMO_RESOLVED_VARIANT.genomicHgvsByBuild.GRCh38) {
      dispatch(transcriptsFetchSucceeded({ result: DEMO_TRANSCRIPT_TABLES, fetchedAt: Date.now(), genomicHgvs: genomic38 }));
      // Transcripts arriving after Start Scoring can still fill the type.
      dispatch(applyVariantTypeSuggestion());
      // The MANE Select transcript can supply the gene and protein change
      // the codon search needs.
      dispatch(fetchCodonVariantsOnceKnown());
    } else {
      dispatch(transcriptsFetchFailed(TRANSCRIPTS_NOT_CONNECTED));
    }
  };
}

export function fetchLdhPredictors(): AppThunk {
  return (dispatch, getState) => {
    const state = getState();
    const caid = (selectDisplayVariant(state).caid || "").trim().toUpperCase();
    dispatch(ldhFetchStarted());
    if (!caid) {
      dispatch(ldhFetchFailed("No CAID to look up."));
      return;
    }
    if (caid === DEMO_LDH_PREDICTORS.caid) {
      const result = DEMO_LDH_PREDICTORS;
      // LDH's ClinVar Variation ID fills the gap when the Allele Registry
      // gave none (the audit entry says so).
      const backfilledClinvarId = !selectResolvedVariant(state)?.clinvarId ? result.clinvar?.variationId || null : null;
      dispatch(ldhFetchSucceeded({ result, fetchedAt: Date.now(), caid, backfilledClinvarId }));
      // A backfilled Variation ID lets ClinVar answer (VAS:541-545).
      dispatch(fetchClinvarOnceKnown());
    } else {
      dispatch(ldhFetchFailed(LDH_NOT_CONNECTED));
    }
  };
}

// Other variants ClinVar has at this variant's codon, searched by gene
// symbol and protein change, leaving out the variant itself (VAS:684-697).
export function fetchCodonVariants(): AppThunk {
  return (dispatch, getState) => {
    const { geneSymbol, proteinChange } = selectDisplayVariant(getState());
    dispatch(codonVariantsFetchStarted());
    // The client's own message when either is missing.
    if (!geneSymbol || !proteinChange) {
      dispatch(codonVariantsFetchFailed("Need both a gene symbol and a protein change (e.g. p.Cys141Tyr) to search by codon."));
      return;
    }
    if (geneSymbol === DEMO_RESOLVED_VARIANT.geneSymbol && proteinChange === DEMO_RESOLVED_VARIANT.proteinChange) {
      dispatch(codonVariantsFetchSucceeded({ result: DEMO_CLINVAR_CODON_VARIANTS, fetchedAt: Date.now(), geneSymbol, proteinChange }));
    } else {
      dispatch(codonVariantsFetchFailed(CODON_VARIANTS_NOT_CONNECTED));
    }
  };
}

// The prototype searches as soon as the gene and protein change are known
// (VAS:698-702): on open when the Allele Registry gave both, else once the
// MANE Select transcript supplies them. Runs the search only if it hasn't
// run yet for this record.
export function fetchCodonVariantsOnceKnown(): AppThunk {
  return (dispatch, getState) => {
    const state = getState();
    const { geneSymbol, proteinChange } = selectDisplayVariant(state);
    if (state.predictedEffect.codonVariants.status === "idle" && geneSymbol && proteinChange) dispatch(fetchCodonVariants());
  };
}

// On open, each lookup runs only once the variant has what it queries by.
export function fetchPredictedEffectDataForRecord(): AppThunk {
  return (dispatch, getState) => {
    const { genomic38, caid } = selectDisplayVariant(getState());
    if (genomic38) dispatch(fetchTranscripts());
    dispatch(fetchCodonVariantsOnceKnown());
    if (caid) dispatch(fetchLdhPredictors());
  };
}

// --- Variant type

// Fills in the type the MANE Select consequence suggests, once per scoring
// session, only while scoring and only if no type is chosen
// (VAS:1006-1022). Runs after anything that could make those true: Start
// Scoring, transcripts arriving, the type being cleared.
export function applyVariantTypeSuggestion(): AppThunk {
  return (dispatch, getState) => {
    const state = getState();
    if (!selectIsPredictedEffectScoringActive(state)) return;
    const { draft, variantTypeAutoFillDone } = state.predictedEffect;
    const suggestion = selectVariantTypeSuggestion(state);
    if (variantTypeAutoFillDone || draft.variantType || !suggestion?.type) return;
    dispatch(
      variantTypeSuggested({
        variantType: suggestion.type,
        terms: suggestion.terms,
        transcriptId: suggestion.transcriptId,
        revel: revelFrom(state),
      }),
    );
  };
}

// Start Scoring: a fresh draft, the three sections' saves cleared (status
// slice), and the suggested type filled in if transcripts are known.
export function startPredictedEffectScoring(): AppThunk {
  return (dispatch) => {
    dispatch(startScoring("predicted-effect"));
    dispatch(applyVariantTypeSuggestion());
  };
}

// The Variant Type select (PredictedEffectSection.jsx:200-214): with no
// type set, the choice applies at once; a different type while one is set
// waits for confirmation, since it clears the draft.
export function chooseVariantType(variantType: PeVariantType): AppThunk {
  return (dispatch, getState) => {
    const state = getState();
    const current = state.predictedEffect.draft.variantType;
    if (current && variantType !== current) {
      dispatch(variantTypeSwitchRequested(variantType));
      return;
    }
    dispatch(variantTypeChosen({ variantType, revel: revelFrom(state) }));
    dispatch(applyVariantTypeSuggestion());
  };
}

// "Confirm switch & clear downstream data".
export function confirmVariantTypeSwitch(): AppThunk {
  return (dispatch, getState) => {
    const state = getState();
    const { pendingVariantType, draft } = state.predictedEffect;
    if (pendingVariantType === null) return;
    dispatch(variantTypeSwitchConfirmed({ from: draft.variantType, to: pendingVariantType, revel: revelFrom(state) }));
    dispatch(applyVariantTypeSuggestion());
  };
}

// Confirm on the "Filled in from Ensembl VEP" note.
export function confirmSuggestedVariantType(): AppThunk {
  return (dispatch, getState) => {
    dispatch(variantTypeConfirmed(getState().predictedEffect.draft.variantType));
  };
}

// The missense amino-acid predictor select: the new tool's version and
// score come from the Linked Data Hub, or stay blank for the curator to
// enter (PredictedEffectSection.jsx:486-502).
export function chooseMisAaPredictor(predictor: string): AppThunk {
  return (dispatch, getState) => {
    const known = getState().predictedEffect.ldh.data?.predictors[predictor];
    dispatch(misAaPredictorChanged({ predictor, version: known?.version || "", score: known?.score ?? "" }));
  };
}

// --- Edits of saved Functional and Informative entries, audit-logged with
// the code they count toward: the missense pathway's code, else the
// variant type's (FunctionalDataSection.jsx:140-146,
// InformativeVariantsSection.jsx:66-73).

export function functionalEvidenceLabel(entry: FunctionalEvidenceRecord): string {
  if (entry.kind === "model-organism") return `Model organism ${entry.modelOrganism || entry.source}`;
  if (entry.kind === "mave") return `MAVE ${entry.source}`;
  return `Literature ${entry.source}`;
}

export function editFunctionalEvidence(entry: FunctionalEvidenceRecord): AppThunk {
  return (dispatch, getState) => {
    const state = getState();
    const codes =
      state.predictedEffect.draft.variantType === "missense"
        ? entry.pathway === "splice"
          ? "SPL_FXN_"
          : "MIS_FXN_"
        : selectPredictedEffectScores(state).peFxnCode || "";
    dispatch(functionalEvidenceEdited({ entry, what: functionalEvidenceLabel(entry), codes }));
  };
}

export function editInformativeVariant(entry: InformativeVariantRecord): AppThunk {
  return (dispatch, getState) => {
    const state = getState();
    const codes =
      state.predictedEffect.draft.variantType === "missense"
        ? entry.pathway === "splice"
          ? "SPL_INF_"
          : "MIS_INF_"
        : selectPredictedEffectScores(state).peInfCode || "";
    dispatch(informativeVariantEdited({ entry, codes }));
  };
}
