// Predicted Effect, Functional Data and Informative Variants scores,
// derived from the shared draft (slices/predictedEffect.ts) and the
// record's exon-presence answer with lib/scoring.ts, as the prototype's
// shell derives them (VAS:1465-1621). Also here: each code's computed
// value for Summary (VAS:1663-1689), the section scores Save Evidence
// publishes (VAS:1843-1845), how each functional entry counts toward its
// pathway, the three tabs' dirty keys and auto-reopen dependencies, and
// what the Ensembl VEP data suggests.
//
// The prototype gated displayed scores behind peReadyToShowScore,
// fxnDocumented and infDocumented, all fixed to true, so every value here
// is the one it shows; the one separate display value is
// peCombinedPredFxnDisplay, which stays null until the prediction it
// builds on is resolved.
import { createSelector } from "@reduxjs/toolkit";
import { functionalDirtyKey, informativeDirtyKey, predictedEffectDirtyKey, type PeDraft } from "../../lib/curationDocument";
import { maneSelectRow, suggestVariantType, type TranscriptTableResult } from "../../lib/ensemblClient";
import { FXN_CODE_BY_TYPE } from "../../lib/referenceData";
import {
  comparisonScore,
  functionalEvidenceContributions,
  functionalEvidenceTotal,
  hasFunctionalEvidence,
  misAminoAcidTotal,
  misResolveParentCode,
  misSpliceTotal,
  molecularMechanismModifiedScore,
  nulFxnCode,
  nulInfCode,
  nulInitialCode,
  nulInitialScore,
  nulCaps,
  nulParentCode,
  splCaps,
  splCombinedPrdSpa,
  splInitialScore,
  type FunctionalEvidenceContributionsResult,
  type MisAminoAcidTotalResult,
  type MisSpliceTotalResult,
  type SplCapsResult,
  type SplCombinedResult,
} from "../../lib/scoring";
import type { RootState } from "../index";
import { selectFunctionalEvidence, selectPeDraft, selectTranscriptLookup } from "../slices/predictedEffect";
import { selectExonPresence } from "../slices/record";
import type { PublishedScore } from "../slices/status";

function clamp(value: number, [low, high]: readonly [number, number]): number {
  return Math.max(low, Math.min(high, value));
}

export interface PredictedEffectScores {
  // Missense (Supplement 6): both pathways are scored, then the higher one
  // applies (ties go to the amino acid pathway). null for other types.
  misAaResult: MisAminoAcidTotalResult | null;
  misSplResult: MisSpliceTotalResult | null;
  misWinner: "MIS" | "SPL" | null;
  // Nonsense and canonical splice: the initial evidence points and code,
  // and the value after the Molecular Mechanism matrix (which only scales
  // a positive initial score). null for missense and before a type.
  peInitialScore: number | null;
  peInitialCode: "NUL_PRD" | "CDS_PRD" | "SPL_PRD" | null;
  peModScore: number | null;
  // Canonical splice's splicing assay step (SPL_SPA) and its caps.
  peSplCombined: SplCombinedResult | null;
  peSplCaps: SplCapsResult | null;
  // The shared exon answer changes a Predicted Effect score right now (it
  // only scales a positive initial score). While false, answering it
  // elsewhere doesn't count as a change to Predicted Effect.
  peUsesExonPresence: boolean;
  // Functional Data's code for this type, and its points: capped on
  // canonical splice's paths, 0 under ND/NA.
  peFxnCode: string | null;
  peFxnPoints: number;
  // Informative Variants' code and the comparison score of the list.
  peInfCode: "NUL_INF" | "CDS_INF" | "SPL_INF" | null;
  peCmpScore: number;
  // The parent code the total is reported under.
  peParentCode: "NUL" | "CDS" | "MIS" | "SPL" | null;
  // Prediction + functional, capped. Supplement text: curation software
  // records both the separate and combined values, though no code names
  // the combination. The display value is null until the prediction is
  // resolved, so a 0 standing in for a missing prediction isn't shown.
  peCombinedPredFxn: number;
  peCombinedPredFxnDisplay: number | null;
  // The variant's Predicted Effect total, including informative variants.
  peTotalScore: number | null;
  // Informative codes' values under their score / ND / NA choice.
  infParentEffective: number | null;
  infAaEffective: number | null;
  infSplEffective: number | null;
}

export function predictedEffectScoresFrom(draft: PeDraft, exonPresence: string): PredictedEffectScores {
  const variantType = draft.variantType;

  // The missense totals read the shared exon answer as d.exonPresence.
  const scoringDraft = { ...draft, exonPresence };
  const misAaResult = variantType === "missense" ? misAminoAcidTotal(scoringDraft) : null;
  const misSplResult = variantType === "missense" ? misSpliceTotal(scoringDraft) : null;
  const misWinner = misAaResult && misSplResult ? misResolveParentCode(misAaResult.total, misSplResult.total) : null;

  const peInitialScore =
    variantType === "nonsense" ? nulInitialScore(draft) : variantType === "canonical-splice" ? splInitialScore(draft) : null;
  const peInitialCode = variantType === "nonsense" ? nulInitialCode(draft) : variantType === "canonical-splice" ? "SPL_PRD" : null;
  // Only ever modifies a positive initial score, so canonical splice's
  // fixed uncertain/unlikely values (0.0/-1.0) pass through unchanged.
  const peModScore =
    variantType === "nonsense"
      ? molecularMechanismModifiedScore(peInitialScore, exonPresence, draft.nulLofMechanism)
      : variantType === "canonical-splice"
        ? molecularMechanismModifiedScore(peInitialScore, exonPresence, draft.splLofMechanism)
        : null;

  // Mirrors where the tab asks the exon question.
  const peUsesExonPresence =
    ((variantType === "nonsense" || variantType === "canonical-splice") && peInitialScore !== null && peInitialScore > 0) ||
    (misAaResult !== null &&
      ((misAaResult.initial ?? 0) > 0 || (draft.misSplImpact === "likely" && !!draft.misSplSubpath && (misSplResult?.initial ?? 0) > 0)));

  // Canonical splice's SPL_SPA step combines with the matrix-modified
  // prediction, capped per sub-path (splCaps). Nonsense has no such step;
  // its caps depend on the code family (nulCaps).
  const peSplCombined = variantType === "canonical-splice" ? splCombinedPrdSpa(peModScore, draft.splAssessment, draft.splSpaAssessment) : null;
  const peSplCaps = variantType === "canonical-splice" ? splCaps(draft.splAssessment) : null;
  const peNulCaps = variantType === "nonsense" ? nulCaps(peInitialCode) : null;

  // Nonsense's FXN/INF/parent codes switch family with the sub-path (NUL_
  // for "NMD predicted, no rescue", CDS_ otherwise); canonical splice and
  // missense have one family each.
  const peFxnCode = variantType === "nonsense" ? nulFxnCode(draft) : (FXN_CODE_BY_TYPE[variantType] ?? null);
  const peFxnPointsRaw = functionalEvidenceTotal(draft.functionalEvidence);
  // Canonical splice's unlikely (violet) path caps SPL_FXN at 0.0 on top.
  const peFxnPointsCapped = peSplCaps ? clamp(peFxnPointsRaw, peSplCaps.fxnCap) : peFxnPointsRaw;
  // ND/NA: this code contributes nothing, whatever entries exist.
  const peFxnPoints = draft.fxnStatus === "score" ? peFxnPointsCapped : 0;
  const peInfCode = variantType === "nonsense" ? nulInfCode(draft) : variantType === "canonical-splice" ? "SPL_INF" : null;
  const peParentCode =
    variantType === "nonsense" ? nulParentCode(draft) : variantType === "missense" ? misWinner : variantType === "canonical-splice" ? "SPL" : null;
  const peCmpScore = comparisonScore(draft.informativeVariants);

  // Prediction (with SPA for canonical splice) + functional, capped before
  // informative variants are added.
  const peCombinedPredFxnBase = peSplCombined ? peSplCombined.combined || 0 : peModScore || 0;
  const peCombinedPredFxnRaw = peCombinedPredFxnBase + peFxnPoints;
  const peCombinedPredFxn =
    peNulCaps
      ? clamp(peCombinedPredFxnRaw, peNulCaps.combinedCap)
      : peSplCaps
        ? clamp(peCombinedPredFxnRaw, peSplCaps.combinedCap)
        : peCombinedPredFxnRaw;
  const peCombinedPredFxnReady = peSplCombined ? peSplCombined.combined !== null : peModScore !== null;

  const peTotalScore =
    misAaResult && misSplResult
      ? misWinner === "SPL"
        ? misSplResult.total
        : misAaResult.total
      : peNulCaps
        ? clamp(peCombinedPredFxn + peCmpScore, peNulCaps.finalCap)
        : peSplCaps
          ? clamp(peCombinedPredFxn + peCmpScore, peSplCaps.finalCap)
          : variantType
            ? peCombinedPredFxn + peCmpScore
            : null;

  return {
    misAaResult,
    misSplResult,
    misWinner,
    peInitialScore,
    peInitialCode,
    peModScore,
    peSplCombined,
    peSplCaps,
    peUsesExonPresence,
    peFxnCode,
    peFxnPoints,
    peInfCode,
    peCmpScore,
    peParentCode,
    peCombinedPredFxn,
    peCombinedPredFxnDisplay: peCombinedPredFxnReady ? peCombinedPredFxn : null,
    peTotalScore,
    infParentEffective: draft.infStatus === "score" ? peCmpScore : null,
    infAaEffective: draft.infAaStatus === "score" && misAaResult ? misAaResult.inf : null,
    infSplEffective: draft.infSplStatus === "score" && misSplResult ? (misSplResult.inf ?? null) : null,
  };
}

export const selectPredictedEffectScores = createSelector([selectPeDraft, selectExonPresence], predictedEffectScoresFrom);

// The prototype's isPredictedEffectScoringActive: Start Scoring was
// clicked. Functional and Informative wait for it too.
export const selectIsPredictedEffectScoringActive = (state: RootState): boolean => state.status["predicted-effect"].scoringActive;

// The Predicted Effect family's codes.
export const PE_FAMILY_CODES = [
  "MIS_PRD",
  "MIS_FXN",
  "MIS_INF",
  "NUL_PRD",
  "NUL_FXN",
  "NUL_INF",
  "CDS_PRD",
  "CDS_FXN",
  "CDS_INF",
  "SPL_PRD",
  "SPL_SPA",
  "SPL_FXN",
  "SPL_INF",
] as const;

// What the record has computed for a Predicted Effect family code, before
// any ND/NA choice or forced NA (the prototype's rawScoreFor, VAS:1663-1689).
// null for codes that don't apply to the variant type or sub-path, and for
// codes outside the family.
export function predictedEffectRawScoreFor(code: string, draft: PeDraft, scores: PredictedEffectScores): number | null {
  const { misAaResult, misSplResult, peInitialCode, peModScore, peFxnPoints, infParentEffective } = scores;
  const type = draft.variantType;
  const evidence = draft.functionalEvidence;
  const nonsense = (initialCode: "NUL_PRD" | "CDS_PRD") => type === "nonsense" && peInitialCode === initialCode;
  switch (code) {
    case "MIS_PRD":
      return misAaResult ? misAaResult.modified : null;
    case "MIS_FXN":
      return misAaResult && hasFunctionalEvidence(evidence, "aa") ? misAaResult.fxn : null;
    case "MIS_INF":
      return misAaResult ? scores.infAaEffective : null;
    case "NUL_PRD":
      return nonsense("NUL_PRD") ? peModScore : null;
    case "NUL_FXN":
      return nonsense("NUL_PRD") && hasFunctionalEvidence(evidence) ? peFxnPoints : null;
    case "NUL_INF":
      return nonsense("NUL_PRD") ? infParentEffective : null;
    case "CDS_PRD":
      return nonsense("CDS_PRD") ? peModScore : null;
    case "CDS_FXN":
      return nonsense("CDS_PRD") && hasFunctionalEvidence(evidence) ? peFxnPoints : null;
    case "CDS_INF":
      return nonsense("CDS_PRD") ? infParentEffective : null;
    case "SPL_PRD":
      return type === "canonical-splice" ? peModScore : misSplResult ? (misSplResult.modified ?? null) : null;
    case "SPL_SPA":
      if (misSplResult) {
        // The likely sub-paths report the assay as withAssay - modified.
        // As in the prototype, a missing value counts as 0 there, so this
        // reads 0.0 on those paths before an assay (or the matrix) is
        // answered.
        if (misSplResult.withAssay !== undefined) return (misSplResult.withAssay ?? 0) - (misSplResult.modified ?? 0);
        return misSplResult.combined ? misSplResult.combined.spaDelta : null;
      }
      return type === "canonical-splice" ? (scores.peSplCombined?.spaDelta ?? null) : null;
    case "SPL_FXN":
      if (misSplResult) return hasFunctionalEvidence(evidence, "splice") ? (misSplResult.fxn ?? null) : null;
      return type === "canonical-splice" && hasFunctionalEvidence(evidence) ? peFxnPoints : null;
    case "SPL_INF":
      return type === "canonical-splice" ? infParentEffective : misSplResult ? scores.infSplEffective : null;
    default:
      return null;
  }
}

export const selectPredictedEffectRawScore = (state: RootState, code: string): number | null =>
  predictedEffectRawScoreFor(code, selectPeDraft(state), selectPredictedEffectScores(state));

// The codes the record's Predicted Effect family offers as tags for an
// internal note (VAS:1865-1869).
export const selectPeFamilyNoteCodes = createSelector([selectPeDraft, selectPredictedEffectScores], (draft, scores): string[] => {
  const { peInitialCode, peFxnCode, peInfCode } = scores;
  if (draft.variantType === "missense") return ["MIS_PRD_", "SPL_PRD_", "SPL_SPA_", "MIS_FXN_", "SPL_FXN_", "MIS_INF_", "SPL_INF_"];
  if (draft.variantType === "canonical-splice") return [peInitialCode, "SPL_SPA", peFxnCode, peInfCode].filter((c): c is string => !!c);
  if (draft.variantType) return [peInitialCode, peFxnCode, peInfCode].filter((c): c is string => !!c);
  return [];
});

// --- Section scores Save Evidence publishes (VAS:1843-1845). Missense's
// dual pathway has no single Predicted Effect or Functional score, so
// those two publish nothing for missense; Informative publishes the
// parent code's total for every type.
export interface PeSectionScores {
  predictedEffect: PublishedScore | null;
  functional: PublishedScore | null;
  informative: PublishedScore | null;
}

export function peSectionScoresFrom(draft: PeDraft, scores: PredictedEffectScores): PeSectionScores {
  const notMissense = draft.variantType !== "missense";
  return {
    predictedEffect: notMissense && scores.peInitialCode && scores.peModScore !== null ? { code: scores.peInitialCode, value: scores.peModScore } : null,
    functional: notMissense && scores.peFxnCode ? { code: scores.peFxnCode, value: scores.peFxnPoints } : null,
    informative: scores.peParentCode && scores.peTotalScore !== null ? { code: scores.peParentCode, value: scores.peTotalScore } : null,
  };
}

export const selectPeSectionScores = createSelector([selectPeDraft, selectPredictedEffectScores], peSectionScoresFrom);

// --- How each functional entry counts toward its pathway's total
// (Supplement 20's rules for combining assays; FunctionalDataSection.jsx:
// 127-129): aa and splice for missense's two pathways, single for every
// other type. Each total is before ND/NA and canonical splice's caps; the
// tab's per-pathway badges show it as is.
export interface FunctionalContributions {
  aa: FunctionalEvidenceContributionsResult;
  splice: FunctionalEvidenceContributionsResult;
  single: FunctionalEvidenceContributionsResult;
}

export const selectFunctionalContributions = createSelector(
  [selectFunctionalEvidence],
  (evidence): FunctionalContributions => ({
    aa: functionalEvidenceContributions(evidence, "aa"),
    splice: functionalEvidenceContributions(evidence, "splice"),
    single: functionalEvidenceContributions(evidence),
  }),
);

// --- Save Evidence snapshots (store/sectionStatus.ts useSectionEvidence).
// Predicted Effect includes the exon answer only while it changes a
// Predicted Effect score (VAS:1508).
export const selectPredictedEffectSnapshot = createSelector(
  [selectPeDraft, selectPredictedEffectScores, selectExonPresence],
  (draft, scores, exonPresence): string => predictedEffectDirtyKey(draft, scores.peUsesExonPresence ? exonPresence : null),
);
export const selectFunctionalSnapshot = createSelector([selectPeDraft], functionalDirtyKey);
export const selectInformativeSnapshot = createSelector([selectPeDraft], informativeDirtyKey);

// --- The values whose change reopens a completed tab
// (useAutoUnmarkOnChange on the curation screen, VAS:2257-2259). The three
// tabs share one draft, so, as in the prototype, any change to it reopens
// all three; Predicted Effect also watches the exon answer while it uses
// it.
export const selectPredictedEffectAutoUnmarkDeps = createSelector(
  [selectPeDraft, selectPredictedEffectScores, selectExonPresence],
  (draft, scores, exonPresence): readonly unknown[] => [draft, scores.peUsesExonPresence ? exonPresence : null],
);
export const selectPeDraftAutoUnmarkDeps = createSelector([selectPeDraft], (draft): readonly unknown[] => [draft]);

// --- What the Ensembl VEP data says

// The variant type the MANE Select consequence suggests (null before
// transcripts load).
export const selectVariantTypeSuggestion = createSelector([selectTranscriptLookup], (lookup) => suggestVariantType(lookup.data));

// The MANE Select transcript the predictor tables label scores with
// (PredictedEffectSection.jsx:144-161): id is the Ensembl form, which the
// Linked Data Hub's transcript ids use; label is the RefSeq change (else
// the Ensembl one) without the gene symbol, since it sits next to LDH's
// bare accessions ("NM_000546.6:c.215C>G").
export interface ManeTranscript {
  id: string | null;
  label: string | null;
}

export function maneTranscriptFrom(transcripts: TranscriptTableResult | null): ManeTranscript | null {
  const maneEnsembl = transcripts?.ensemblTranscripts.find((t) => t.mane);
  const maneRefSeq = transcripts?.refSeqTranscripts.find((t) => t.mane);
  if (!maneEnsembl && !maneRefSeq) return null;
  const label = (maneRefSeq || maneEnsembl)?.change.replace(/\([A-Za-z0-9_-]+\):/, ":") || null;
  return { id: maneEnsembl?.transcriptId || null, label };
}

export const selectManeTranscript = createSelector([selectTranscriptLookup], (lookup) => maneTranscriptFrom(lookup.data));

// The MANE Select row (RefSeq preferred), or null before transcripts load.
export const selectManeSelectRow = createSelector([selectTranscriptLookup], (lookup) => maneSelectRow(lookup.data));
