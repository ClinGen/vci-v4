// Population Observations scores, derived from the population slice and
// the record's mode of inheritance with lib/scoring.ts (prototype
// VAS:1395-1461). The Population tab shows them; other tabs read POP_FRQ's
// effect on them (classified alone, CLN suppression) through the
// selectors at the end and store/selectors/forcedNA.ts.
import { createSelector } from "@reduxjs/toolkit";
import type { PopFrqInput, PopHmzInput } from "../../lib/curationDocument";
import {
  POP_FRQ_NO_FAF_VALUE,
  popFrqBinScore,
  popFrqClassifiesAlone,
  popFrqNeedsOtherSourceCheck,
  popFrqSuppressesCaseEvidence,
  popHmzHasTable7Row,
  popHmzIncludesHemizygotes,
  popHmzScoreFromCount,
  popHmzTotalOccurrences,
  popModeIsAutomatic,
  popModeNeedsRationale,
  popStatusForMode,
  popSubtotalScore,
} from "../../lib/scoring";
import type { RootState } from "../index";
import { selectPopFrq, selectPopHmz } from "../slices/population";

export interface PopulationScores {
  // "score", "nd" or "na", from the scoring mode.
  popFrqStatus: string;
  popFrqNoFaf: boolean;
  // FAF ÷ DAFT; null unless Automatic with a usable DAFT and FAF.
  fafRatio: number | null;
  // What POP_FRQ resolves to under its mode (null = Not Evaluated): an
  // override without its rationale, or Manual without a value, resolves to
  // nothing.
  popFrqFinalValue: number | null;
  // The value that counts: null when ND/NA or not evaluated.
  popFrqEffectiveValue: number | null;
  // Figure 1's >=15x DAFT question applies (POP_FRQ is −6.0).
  popFrqNeedsPlpCheck: boolean;
  // ...and hasn't been answered, which blocks Save Evidence.
  popFrqPlpCheckMissing: boolean;
  // "No": the variant is classified on POP_FRQ alone; every other code is
  // Not Applicable.
  popFrqAlone: boolean;
  // −3.0 or below: affected and de novo case evidence is Not Applicable.
  popFrqSuppressesCln: boolean;
  // NA while POP_FRQ classifies alone, on top of the curator's mode.
  popHmzStatus: string;
  // Supplement 3 Table 7 has a row for the mode of inheritance.
  popHmzHasTableRow: boolean;
  // Hemizygotes count toward POP_HMZ (X-linked only).
  popHmzIncludesHemi: boolean;
  popHmzOccurrences: number | null;
  popHmzValue: number | null;
  popHmzEffectiveValue: number | null;
  // A code not scored automatically still needs its rationale: blocks
  // Save Evidence.
  popRationaleMissing: boolean;
  // POP_FRQ + POP_HMZ, capped at −10; null until either has a value.
  popSubtotal: number | null;
}

export function populationScoresFrom(popFrq: PopFrqInput, popHmz: PopHmzInput, modeOfInheritance: string): PopulationScores {
  // --- POP_FRQ
  const daftNum = parseFloat(popFrq.daft);
  const fafNum = parseFloat(popFrq.vbcFaf);
  const popFrqStatus = popStatusForMode(popFrq.scoringMode);
  const popFrqNoFaf = popFrq.scoringMode === "no_faf";
  // Only Automatic computes, so the ratio is null under any override.
  const canAutoScore = popModeIsAutomatic(popFrq.scoringMode) && !isNaN(daftNum) && daftNum > 0 && !isNaN(fafNum);
  const fafRatio = canAutoScore ? fafNum / daftNum : null;
  const popFrqAutoValue = fafRatio !== null ? popFrqBinScore(fafRatio) : null;
  const popFrqRationaleMet = !popModeNeedsRationale(popFrq.scoringMode) || popFrq.rationale.trim() !== "";
  const popFrqFinalValue = popFrqNoFaf
    ? popFrqRationaleMet
      ? POP_FRQ_NO_FAF_VALUE
      : null
    : popFrq.scoringMode === "manual"
      ? popFrqRationaleMet && popFrq.overrideValue !== ""
        ? Number(popFrq.overrideValue)
        : null
      : popFrqAutoValue;
  const popFrqEffectiveValue = popFrqStatus === "score" && popFrqFinalValue !== null ? popFrqFinalValue : null;

  // Figure 1's >=15x branch, asked whenever POP_FRQ is −6.0 by any route.
  // Nothing is forced until it's answered.
  const popFrqNeedsPlpCheck = popFrqNeedsOtherSourceCheck(popFrqEffectiveValue);
  const popFrqPlpCheckMissing = popFrqNeedsPlpCheck && !popFrq.otherSourcePlp;
  const popFrqAlone = popFrqClassifiesAlone(popFrqEffectiveValue, popFrq.otherSourcePlp);
  const popFrqSuppressesCln = popFrqSuppressesCaseEvidence(popFrqEffectiveValue);

  // --- POP_HMZ
  // Derived, so answering "Yes" (or the bin moving) restores the
  // curator's own mode.
  const popHmzStatus = popFrqAlone ? "na" : popStatusForMode(popHmz.scoringMode);
  const popHmzHasTableRow = popHmzHasTable7Row(modeOfInheritance);
  const popHmzIncludesHemi = popHmzIncludesHemizygotes(modeOfInheritance);
  const popHmzOccurrences = popHmzTotalOccurrences(popHmz.homozygoteCount, popHmz.hemizygoteCount, modeOfInheritance);
  const popHmzComputedValue = popHmzOccurrences !== null ? popHmzScoreFromCount(popHmzOccurrences, modeOfInheritance) : null;
  const popHmzRationaleMet = !popModeNeedsRationale(popHmz.scoringMode) || popHmz.rationale.trim() !== "";
  const popHmzValue =
    popHmz.scoringMode === "manual"
      ? popHmzRationaleMet && popHmz.overrideValue !== ""
        ? Number(popHmz.overrideValue)
        : null
      : popHmzComputedValue;
  const popHmzEffectiveValue = popHmzStatus === "score" && popHmzValue !== null ? popHmzValue : null;

  const popRationaleMissing = !popFrqRationaleMet || !popHmzRationaleMet;

  // --- Subtotal (floored at −10 by lib/scoring.ts).
  const popSubtotal = popSubtotalScore(popFrqEffectiveValue, popHmzEffectiveValue);

  return {
    popFrqStatus,
    popFrqNoFaf,
    fafRatio,
    popFrqFinalValue,
    popFrqEffectiveValue,
    popFrqNeedsPlpCheck,
    popFrqPlpCheckMissing,
    popFrqAlone,
    popFrqSuppressesCln,
    popHmzStatus,
    popHmzHasTableRow,
    popHmzIncludesHemi,
    popHmzOccurrences,
    popHmzValue,
    popHmzEffectiveValue,
    popRationaleMissing,
    popSubtotal,
  };
}

const selectModeOfInheritanceValue = (state: RootState) => state.record.modeOfInheritance.value;

export const selectPopulationScores = createSelector([selectPopFrq, selectPopHmz, selectModeOfInheritanceValue], populationScoresFrom);

// POP_FRQ's effect on the rest of the record (Supplement 3, Figure 1).
export const selectPopFrqEffectiveValue = (state: RootState) => selectPopulationScores(state).popFrqEffectiveValue;
export const selectPopFrqAlone = (state: RootState) => selectPopulationScores(state).popFrqAlone;
export const selectPopFrqSuppressesCln = (state: RootState) => selectPopulationScores(state).popFrqSuppressesCln;

// The inputs whose change reopens a completed Population tab: the
// prototype's list (VAS:2255), for useAutoUnmarkOnChange on the curation
// screen. DAFT, DAFT method, FAF, the sources, the QC flags and the >=15x
// answer aren't in it (editing them still shows the evidence as unsaved).
export const selectPopulationAutoUnmarkDeps = createSelector([selectPopFrq, selectPopHmz], (popFrq, popHmz): readonly string[] => [
  popFrq.overrideValue,
  popFrq.rationale,
  popFrq.comment,
  popFrq.scoringMode,
  popHmz.homozygoteCount,
  popHmz.hemizygoteCount,
  popHmz.scoringMode,
  popHmz.overrideValue,
  popHmz.rationale,
  popHmz.comment,
]);
