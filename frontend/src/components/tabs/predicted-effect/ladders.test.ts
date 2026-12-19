// ladders.ts takes each option's points from lib/scoring.ts. These tests
// pin the points each ladder shows to the prototype's hand-written values
// (PredictedEffectSection.jsx:42-91), so a scoring change that alters a
// ladder is noticed, and pin down the one known mismatch (see ladders.ts).
import { describe, expect, it } from "vitest";
import { emptyPeDraft } from "../../../lib/curationDocument";
import { misSpliceOrangeUpperTotal } from "../../../lib/scoring";
import { MIS_SPL_ORANGE_LADDER, NUL_ALT_START_LADDER, NUL_NO_NMD_LADDER, SPL_FRAMESHIFT_LADDER, SPL_NO_FRAMESHIFT_LADDER } from "./ladders";
import type { CriteriaChoice } from "../../ui/CriteriaChoiceList";

const shown = (ladder: CriteriaChoice[]) => ladder.map((o) => [o.value, o.points]);

describe("Initial Evidence Points ladders [prototype]", () => {
  it("nonsense, NMD predicted, alternative start codon", () => {
    expect(shown(NUL_ALT_START_LADDER)).toEqual([["retains-function", -1], [">50", 6], [">25", 4], [">10", 2], ["<10", 0]]);
  });

  it("nonsense, NMD not predicted", () => {
    expect(shown(NUL_NO_NMD_LADDER)).toEqual([[">50", 6], [">25", 4], [">10", 2], ["<10", 0]]);
  });

  it("canonical splice, NMD not predicted, disrupts reading frame", () => {
    expect(shown(SPL_FRAMESHIFT_LADDER)).toEqual([[">50", 6], [">25", 4], [">10", 2], ["<10", 0]]);
  });

  it("canonical splice, NMD not predicted, no reading-frame impact", () => {
    expect(shown(SPL_NO_FRAMESHIFT_LADDER)).toEqual([
      ["rescue", -1], [">50", 6], [">25", 4], [">10", 2], ["<=10-damaging", 1], ["<=10-indeterminate", 0], ["<=10-benign", -0.5],
    ]);
  });

  it("missense orange (lower orange's points)", () => {
    expect(shown(MIS_SPL_ORANGE_LADDER)).toEqual([
      ["rescue", -1], [">50", 3], [">25", 2], [">10", 1], ["<=10-damaging", 0.5], ["<=10-indeterminate", 0], ["<=10-benign", -0.5],
    ]);
  });

  // Known gap: the prototype shows the 7-tier ladder on upper orange too,
  // but scoring.ts follows Supplement 6's 5-tier figure for that path. If
  // either side changes, update ladders.ts and this test together.
  it("missense upper orange: the four shared tiers match; the <=10 tiers score nothing", () => {
    const upper = (value: string) =>
      misSpliceOrangeUpperTotal({
        ...emptyPeDraft(),
        misSplImpact: "likely",
        misSplSubpath: "upper-orange",
        misSplUpperProteinImpact: value,
      }).initial;
    for (const o of MIS_SPL_ORANGE_LADDER) {
      if (o.value.startsWith("<=10")) expect(upper(o.value), o.value).toBeNull();
      else expect(upper(o.value), o.value).toBe(o.points);
    }
    // scoring.ts's "<10" tier, which the ladder doesn't offer.
    expect(upper("<10")).toBe(0);
    expect(MIS_SPL_ORANGE_LADDER.some((o) => o.value === "<10")).toBe(false);
  });
});
