// Evidence codes that are Not Applicable because of other evidence, not
// because a curator chose ND/NA (prototype VAS:1719-1735). Derived from the
// record's data, so they sit on top of a curator's own ND/NA and can't be
// switched off by hand; the code's computed score is kept underneath and
// counts again as soon as the rule stops applying.
//
// The rules are checked in order and the first that applies is the one
// reported. Population's two come first; Clinical's inheritance rules
// (CLN_ALT for autosomal recessive, CLN_DNV for mitochondrial, Supplement
// 4) follow them, as in the prototype.
//
// Case-control mode (end of file) is a separate rule of the same kind: a
// case-control study with positive points takes the place of individual
// case counting (VAS:1765-1774).
import { createSelector } from "@reduxjs/toolkit";
import { POP_FRQ_SUPPRESSED_CLN_CODES, clnAltApplicable, clnCcsIsPositive, clnDnvApplicable } from "../../lib/scoring";
import type { RootState } from "../index";
import { selectPopulationScores } from "./population";

export type ForcedNARuleKey = "popFrqAlone" | "popFrqSuppression" | "altRecessive" | "dnvMitochondrial";

// What the rules look at.
export interface ForcedNAContext {
  popFrqAlone: boolean;
  popFrqSuppressesCln: boolean;
  popFrqEffectiveValue: number | null;
  modeOfInheritance: string;
}

export interface ForcedNARule {
  key: ForcedNARuleKey;
  applies: (code: string, context: ForcedNAContext) => boolean;
  // Shown wherever the code reads NA (Summary, the Clinical table).
  reason: (context: ForcedNAContext) => string;
}

export const FORCED_NA_RULES: readonly ForcedNARule[] = [
  // Figure 1's >=15x DAFT "No" branch: "POP_FRQ −6.0, all other criteria NA".
  {
    key: "popFrqAlone",
    applies: (code, context) => context.popFrqAlone && code !== "POP_FRQ",
    reason: () =>
      "POP_FRQ is -6.0 and the variant has no P/LP classification elsewhere — per Supplement 3 Figure 1, all other criteria are Not Applicable.",
  },
  // A variant frequent enough for −3.0 or −6.0 is too common to be causal,
  // so affected and de novo case evidence stops applying.
  {
    key: "popFrqSuppression",
    applies: (code, context) => context.popFrqSuppressesCln && POP_FRQ_SUPPRESSED_CLN_CODES.includes(code),
    reason: (context) =>
      `POP_FRQ is ${context.popFrqEffectiveValue?.toFixed(1)} — per Supplement 3 Figure 1, affected and de novo case evidence is Not Applicable at -3.0 or below.`,
  },
  // Supplement 4: CLN_ALT "should not be used for a MDE with an autosomal
  // recessive inheritance".
  {
    key: "altRecessive",
    applies: (code, context) => code === "CLN_ALT" && !clnAltApplicable(context.modeOfInheritance),
    reason: () => "Per Supplement 4, alternative-cause evidence (CLN_ALT) is not used for autosomal recessive disease entities.",
  },
  // Supplement 4: CLN_DNV "should not be used for MDEs with mitochondrial
  // inheritance".
  {
    key: "dnvMitochondrial",
    applies: (code, context) => code === "CLN_DNV" && !clnDnvApplicable(context.modeOfInheritance),
    reason: () => "Per Supplement 4, de novo evidence (CLN_DNV) is not used for mitochondrial inheritance.",
  },
];

export function forcedNARuleFor(code: string, context: ForcedNAContext): ForcedNARule | null {
  return FORCED_NA_RULES.find((rule) => rule.applies(code, context)) ?? null;
}

// "" when no rule applies.
export function forcedNAReasonFor(code: string, context: ForcedNAContext): string {
  return forcedNARuleFor(code, context)?.reason(context) ?? "";
}

export const selectForcedNAContext = createSelector(
  [selectPopulationScores, (state: RootState) => state.record.modeOfInheritance.value],
  (scores, modeOfInheritance): ForcedNAContext => ({
    popFrqAlone: scores.popFrqAlone,
    popFrqSuppressesCln: scores.popFrqSuppressesCln,
    popFrqEffectiveValue: scores.popFrqEffectiveValue,
    modeOfInheritance,
  }),
);

export const selectForcedNARule = (state: RootState, code: string): ForcedNARuleKey | null =>
  forcedNARuleFor(code, selectForcedNAContext(state))?.key ?? null;

export const selectCodeForcedNA = (state: RootState, code: string): boolean => selectForcedNARule(state, code) !== null;

export const selectForcedNAReason = (state: RootState, code: string): string => forcedNAReasonFor(code, selectForcedNAContext(state));

// Case-control mode (Supplement 4): "When the CLN_CCS_ evidence code is
// assigned positive points, regardless of the point value, all other
// Clinical Observation (CLN) codes should be marked as NA", with CLN_DNV
// the documented exception (de novo cases found in the cohort still
// count). A study scoring 0.0 or below leaves individual case counting in
// place. In the prototype this isn't one of the rules above: the Clinical
// table reads these codes N/A, and the record's CLN figure counts CLN_CCS
// instead of them, but Summary still shows their values.
export const CASE_CONTROL_NA_CODES: readonly string[] = ["CLN_AFF", "CLN_UAF", "CLN_ALT"];

export function caseControlMakesNA(code: string, ccsValue: number | null | undefined): boolean {
  return clnCcsIsPositive(ccsValue) && CASE_CONTROL_NA_CODES.includes(code);
}
