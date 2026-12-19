// Predicted Effect's "Initial Evidence Points" ladders, as data for
// CriteriaChoiceList (prototype PredictedEffectSection.jsx:42-91). Each
// option's conditions sit on their own lines; the wording is the
// supplements' (reviewer feedback D4, Nov 2026).
//
// Each option's points are what lib/scoring.ts gives for choosing it
// (nulInitialScore, splInitialScore, misSpliceOrangeLowerTotal), so the
// ladder can't show a value the score doesn't use. The prototype writes
// the points out by hand.
//
// Known mismatch, ported as the prototype has it: both missense orange
// sub-paths show the 7-tier ladder, but scoring.ts gives upper-orange
// (frameshift, NMD not predicted) a 5-tier scale (rescue, >50, >25, >10,
// <10), so its three "<=10" options score nothing there, and its "<10"
// tier (0.0) isn't offered. Supplement 6's figure for that path is what
// scoring.ts follows; the ladder needs the product owner's call. The
// ladder shows lower-orange's points, which match upper-orange's for the
// four tiers they share.
import { emptyPeDraft } from "../../../lib/curationDocument";
import { misSpliceOrangeLowerTotal, nulInitialScore, splInitialScore } from "../../../lib/scoring";
import type { CriteriaChoice } from "../../ui/CriteriaChoiceList";

type Option = Omit<CriteriaChoice, "points">;

const orOpt = (value: string, ...conditions: string[]): Option => ({ value, conditions, joiner: "or" });
const andOpt = (value: string, ...conditions: string[]): Option => ({ value, conditions, joiner: "and" });
const MM = "implicated in the Molecular Mechanism";

// Adds each option's points from lib/scoring.ts. An option scoring.ts
// doesn't score is a programming error, caught by ladders.test.ts.
function withPoints(pointsFor: (value: string) => number | null, options: Option[]): CriteriaChoice[] {
  return options.map((o) => {
    const points = pointsFor(o.value);
    if (points === null) throw new Error(`Ladder option "${o.value}" has no score in lib/scoring.ts`);
    return { ...o, points };
  });
}

// Nonsense, NMD predicted, putative alternative start codon (5 tiers).
export const NUL_ALT_START_LADDER = withPoints(
  (value) => nulInitialScore({ nulNmd: "predicted", nulAltStart: "predicted-rescue", nulAltStartFunction: value }),
  [
    orOpt("retains-function", "Functional data shows shorter protein using the alternative inframe start retains function vs. full-length transcript"),
    orOpt(">50", "Removes/alters >50% of protein", `use of alternative start removes/alters an entire critical functional domain ${MM}`),
    orOpt(">25", "Removes/alters >25% of protein", `use of alternative start removes/alters a portion of a critical functional domain ${MM}`),
    orOpt(">10", "Removes/alters >10% of protein", "use of alternative start removes/alters a region with some evidence in the Molecular Mechanism"),
    orOpt("<10", "Removes/alters <10% of protein", "use of alternative start impacts a region with unknown/no known function in the Molecular Mechanism"),
  ],
);

// Nonsense, NMD not predicted (4 tiers).
export const NUL_NO_NMD_LADDER = withPoints(
  (value) => nulInitialScore({ nulNmd: "not-predicted", nulProteinImpact: value }),
  [
    orOpt(">50", "Removes/alters >50% of protein", `removes/alters entire critical functional domain ${MM}`),
    orOpt(">25", "Removes/alters >25% of protein", `removes/alters a portion of a critical functional domain ${MM}`),
    orOpt(">10", "Removes/alters >10% of protein", "removes/alters a region with some evidence in the Molecular Mechanism"),
    orOpt("<10", "Removes/alters <10% of protein", "role of region in protein function is unknown"),
  ],
);

// Canonical splice, likely, NMD not predicted, disrupts reading frame.
export const SPL_FRAMESHIFT_LADDER = withPoints(
  (value) => splInitialScore({ splAssessment: "likely", splNmd: "not-predicted-frameshift", splProteinImpact: value }),
  [
    orOpt(">50", "Removes/alters >50% of protein"),
    orOpt(">25", "Removes/alters >25% of protein"),
    orOpt(">10", "Removes/alters >10% of protein"),
    orOpt("<10", "Removes/alters <10% of protein"),
  ],
);

// The 7-tier "no frameshift" scale. Canonical splice (Supplement 11,
// Figure 10) and missense's orange sub-paths (Supplement 6) share its
// shape but not its points or its in silico tool wording.
function sevenTierOptions(tool: string): Option[] {
  return [
    orOpt("rescue", "Alternative start codon known to rescue 5' introduced PTC"),
    orOpt(">50", "Removes/alters >50% of protein", `removes/alters entire critical functional domain ${MM}`),
    orOpt(">25", "Removes/alters >25% of protein", `removes/alters a portion of a critical functional domain ${MM}`),
    orOpt(">10", "Removes/alters >10% of protein", "removes/alters a region with some evidence in the Molecular Mechanism"),
    andOpt("<=10-damaging", "Removes/alters ≤10% of protein", `an in silico ${tool} suggests a damaging impact`),
    andOpt("<=10-indeterminate", "Removes/alters ≤10% of protein", `no in silico ${tool} score is available or is indeterminate`),
    andOpt("<=10-benign", "Removes/alters ≤10% of protein", `an in silico ${tool} suggests a benign impact`),
  ];
}

export const SPL_NO_FRAMESHIFT_LADDER = withPoints(
  (value) => splInitialScore({ splAssessment: "likely", splNmd: "not-predicted-no-frameshift", splNoFrameshiftProteinImpact: value }),
  sevenTierOptions("protein-deletion tool"),
);

export const MIS_SPL_ORANGE_LADDER = withPoints(
  (value) =>
    misSpliceOrangeLowerTotal({
      ...emptyPeDraft(),
      misSplImpact: "likely",
      misSplSubpath: "lower-orange",
      misSplLowerProteinImpact: value,
    }).initial,
  sevenTierOptions("inframe predictive tool"),
);
