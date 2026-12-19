// Every evidence code's score and comment for the Summary tab's Code
// Summary table, from the slices and the other selectors with
// lib/scoring.ts (prototype SummarySection.jsx:84-131, VAS:1652-1745).
// The record total and classification above the table come from
// store/selectors/classification.ts, like the header pill's.
//
// A code's state, in order of precedence (the prototype's scoreState):
//   1. Not Applicable because of other evidence (store/selectors/forcedNA.ts);
//   2. the curator's own ND or NA choice;
//   3. its live score;
//   4. otherwise Not Evaluated.
//
// As in the prototype, case-control mode doesn't change this table: the
// Clinical tab reads CLN_AFF, CLN_UAF and CLN_ALT as N/A once a study
// scores positive points, but here they keep their values. And codes whose
// ND/NA choice lives inside their own tab's inputs (POP_FRQ and POP_HMZ's
// scoring mode, the Functional and Informative statuses) show their
// resulting value or Not Evaluated, not ND/NA (prototype HANDOFF.md, "Known
// remaining limitation").
import { createSelector } from "@reduxjs/toolkit";
import { CLINICAL_COMMENT_CODES, type ClinicalCommentCode, type CodeOverrideStatus, type PeDraft } from "../../lib/curationDocument";
import { CASE_ROW_ORDER, type CaseRowCode } from "../../lib/scoring";
import { selectCodeComments, selectEvidenceOverrides } from "../slices/clinical";
import { selectPopFrq, selectPopHmz } from "../slices/population";
import { selectPeDraft } from "../slices/predictedEffect";
import { selectClinicalScores } from "./clinical";
import { forcedNARuleFor, selectForcedNAContext } from "./forcedNA";
import { selectPopulationScores, type PopulationScores } from "./population";
import { predictedEffectRawScoreFor, selectPredictedEffectScores, type PredictedEffectScores } from "./predictedEffect";

// Every code in the SVCv4.0 framework, in the table's order.
export const SUMMARY_CODES = [
  "POP_FRQ",
  "POP_HMZ",
  "CLN_UAF",
  "CLN_ALT",
  "CLN_AFF",
  "CLN_DNV",
  "CLN_CCS",
  "LOC_PHE",
  "LOC_SEG",
  "LOC",
  "MIS_PRD",
  "MIS_FXN",
  "MIS_INF",
  "CDS_PRD",
  "CDS_FXN",
  "CDS_INF",
  "NUL_PRD",
  "NUL_FXN",
  "NUL_INF",
  "SPL_PRD",
  "SPL_SPA",
  "SPL_FXN",
  "SPL_INF",
  "NCG_PRD",
  "NCG_FXN",
  "NCG_INF",
  "REG_PRD",
  "REG_FXN",
  "REG_INF",
] as const;

export type SummaryCode = (typeof SUMMARY_CODES)[number];

export type SummaryScoreState = { type: "score"; value: number } | { type: "nd" } | { type: "na" } | { type: "notEvaluated" };

export interface SummaryCodeEntry {
  state: SummaryScoreState;
  // The curator's comment for the code; "" for none.
  comment: string;
}

// --- Raw scores (the prototype's rawScoreFor)

export interface RawScoreInputs {
  population: Pick<PopulationScores, "popFrqEffectiveValue" | "popHmzEffectiveValue">;
  clinicalRaw: Record<CaseRowCode, number | null>;
  peDraft: PeDraft;
  peScores: PredictedEffectScores;
}

function isCaseRowCode(code: string): code is CaseRowCode {
  return (CASE_ROW_ORDER as readonly string[]).includes(code);
}

// What the record has computed for a code before forced NA and the
// curator's ND/NA choice. null when nothing is computed, and for NCG_ and
// REG_, which have no scoring yet.
export function rawScoreFor(code: string, inputs: RawScoreInputs): number | null {
  if (code === "POP_FRQ") return inputs.population.popFrqEffectiveValue;
  if (code === "POP_HMZ") return inputs.population.popHmzEffectiveValue;
  if (isCaseRowCode(code)) return inputs.clinicalRaw[code];
  return predictedEffectRawScoreFor(code, inputs.peDraft, inputs.peScores);
}

// The prototype's scoreState. An ND or NA code carries no value.
export function summaryScoreState(raw: number | null, forcedNA: boolean, override: CodeOverrideStatus): SummaryScoreState {
  if (forcedNA) return { type: "na" };
  if (override === "nd" || override === "na") return { type: override };
  if (raw !== null) return { type: "score", value: raw };
  return { type: "notEvaluated" };
}

// --- Comments (the prototype's commentFor)

export interface SummaryComments {
  popFrq: string;
  popHmz: string;
  // Predicted Effect, Functional Data and Informative Variants keep one
  // comment each, shown under every code of that step.
  prd: string;
  fxn: string;
  inf: string;
  // Clinical and Locus's "Comment for Summary" per aggregated code.
  clinical: Record<ClinicalCommentCode, string>;
}

const PE_PRD_CODES: readonly string[] = ["MIS_PRD", "CDS_PRD", "NUL_PRD", "SPL_PRD", "SPL_SPA"];
const PE_FXN_CODES: readonly string[] = ["MIS_FXN", "CDS_FXN", "NUL_FXN", "SPL_FXN"];
const PE_INF_CODES: readonly string[] = ["MIS_INF", "CDS_INF", "NUL_INF", "SPL_INF"];

function isClinicalCommentCode(code: string): code is ClinicalCommentCode {
  return (CLINICAL_COMMENT_CODES as readonly string[]).includes(code);
}

// CLN_CCS has none (its form's general comment covers it), nor do LOC,
// NCG_ and REG_.
export function summaryCommentFor(code: string, comments: SummaryComments): string {
  if (code === "POP_FRQ") return comments.popFrq;
  if (code === "POP_HMZ") return comments.popHmz;
  if (PE_PRD_CODES.includes(code)) return comments.prd;
  if (PE_FXN_CODES.includes(code)) return comments.fxn;
  if (PE_INF_CODES.includes(code)) return comments.inf;
  if (isClinicalCommentCode(code)) return comments.clinical[code];
  return "";
}

// --- The table

const selectRawScoreInputs = createSelector(
  [selectPopulationScores, selectClinicalScores, selectPeDraft, selectPredictedEffectScores],
  (population, clinical, peDraft, peScores): RawScoreInputs => ({ population, clinicalRaw: clinical.raw, peDraft, peScores }),
);

const selectSummaryComments = createSelector(
  [selectPopFrq, selectPopHmz, selectPeDraft, selectCodeComments],
  (popFrq, popHmz, draft, clinical): SummaryComments => ({
    popFrq: popFrq.comment,
    popHmz: popHmz.comment,
    prd: draft.prdComment,
    fxn: draft.fxnComment,
    inf: draft.infComment,
    clinical,
  }),
);

export const selectSummaryCodes = createSelector(
  [selectRawScoreInputs, selectForcedNAContext, selectEvidenceOverrides, selectSummaryComments],
  (inputs, forcedNAContext, overrides, comments): Record<SummaryCode, SummaryCodeEntry> => {
    const entries = SUMMARY_CODES.map((code): [SummaryCode, SummaryCodeEntry] => [
      code,
      {
        state: summaryScoreState(rawScoreFor(code, inputs), forcedNARuleFor(code, forcedNAContext) !== null, overrides[code] ?? "score"),
        comment: summaryCommentFor(code, comments),
      },
    ]);
    return Object.fromEntries(entries) as Record<SummaryCode, SummaryCodeEntry>;
  },
);
