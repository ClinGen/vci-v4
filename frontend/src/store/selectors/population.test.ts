import { describe, expect, it } from "vitest";
import { emptyPopulationSlice, type PopFrqInput, type PopHmzInput } from "../../lib/curationDocument";
import { DEMO_RESOLVED_VARIANT } from "../../lib/demoData";
import { recordOpened } from "../actions";
import { makeStore } from "../index";
import { setPopFrqField, setPopFrqOtherSourcePlp, setPopHmzField } from "../slices/population";
import { setModeOfInheritance } from "../slices/record";
import {
  populationScoresFrom,
  selectPopFrqAlone,
  selectPopFrqEffectiveValue,
  selectPopFrqSuppressesCln,
  selectPopulationAutoUnmarkDeps,
  selectPopulationScores,
} from "./population";

const AD = "Autosomal dominant inheritance (HP:0000006)";
const XLR = "X-linked recessive inheritance (HP:0001419)";
const MITO = "Mitochondrial inheritance (HP:0001427)";

function scores(popFrq: Partial<PopFrqInput> = {}, popHmz: Partial<PopHmzInput> = {}, moi = AD) {
  const empty = emptyPopulationSlice();
  return populationScoresFrom({ ...empty.popFrq, ...popFrq }, { ...empty.popHmz, ...popHmz }, moi);
}

// FAF at the given multiple of a 0.001 DAFT.
const atRatio = (ratio: number) => ({ daft: "0.001", vbcFaf: String(ratio * 0.001) });

describe("POP_FRQ", () => {
  it("scores FAF ÷ DAFT by bin when Automatic", () => {
    expect(scores(atRatio(1)).popFrqEffectiveValue).toBe(0);
    expect(scores(atRatio(2)).popFrqEffectiveValue).toBe(-1);
    expect(scores(atRatio(6)).popFrqEffectiveValue).toBe(-3);
    expect(scores(atRatio(20)).popFrqEffectiveValue).toBe(-6);
    expect(scores(atRatio(2)).fafRatio).toBeCloseTo(2);
  });

  it("is Not Evaluated until DAFT and FAF are usable", () => {
    for (const input of [{}, { daft: "0.001" }, { vbcFaf: "0.01" }, { daft: "0", vbcFaf: "0.01" }]) {
      const s = scores(input);
      expect([s.fafRatio, s.popFrqFinalValue, s.popFrqEffectiveValue, s.popSubtotal]).toEqual([null, null, null, null]);
      expect(s.popFrqStatus).toBe("score");
    }
  });

  it("scores 0.0 for No FAF, once there's a rationale", () => {
    const without = scores({ scoringMode: "no_faf" });
    expect([without.popFrqNoFaf, without.popFrqFinalValue, without.popRationaleMissing]).toEqual([true, null, true]);
    const withRationale = scores({ scoringMode: "no_faf", rationale: "Absent from gnomAD" });
    expect([withRationale.popFrqFinalValue, withRationale.popFrqEffectiveValue, withRationale.popRationaleMissing]).toEqual([0, 0, false]);
  });

  it("takes a Manual value only with its rationale, and ignores the ratio", () => {
    expect(scores({ ...atRatio(20), scoringMode: "manual", overrideValue: "-3" }).popFrqFinalValue).toBeNull();
    const manual = scores({ ...atRatio(20), scoringMode: "manual", overrideValue: "-3", rationale: "Founder effect" });
    expect([manual.fafRatio, manual.popFrqEffectiveValue]).toEqual([null, -3]);
    expect(scores({ scoringMode: "manual", rationale: "Founder effect" }).popFrqFinalValue).toBeNull();
  });

  it("counts nothing under ND or NA, and still asks for a rationale", () => {
    for (const mode of ["nd", "na"]) {
      const s = scores({ ...atRatio(20), scoringMode: mode });
      expect([s.popFrqStatus, s.popFrqFinalValue, s.popFrqEffectiveValue, s.popRationaleMissing]).toEqual([mode, null, null, true]);
      expect(s.popFrqNeedsPlpCheck).toBe(false);
    }
  });

  it("withdraws CLN_AFF and CLN_DNV at −3.0 and below", () => {
    expect(scores(atRatio(2)).popFrqSuppressesCln).toBe(false);
    expect(scores(atRatio(6)).popFrqSuppressesCln).toBe(true);
    expect(scores(atRatio(20)).popFrqSuppressesCln).toBe(true);
  });

  it("asks the ≥15× question at −6.0 and classifies alone only on No", () => {
    const unanswered = scores(atRatio(20));
    expect([unanswered.popFrqNeedsPlpCheck, unanswered.popFrqPlpCheckMissing, unanswered.popFrqAlone]).toEqual([true, true, false]);
    const no = scores({ ...atRatio(20), otherSourcePlp: "no" });
    expect([no.popFrqPlpCheckMissing, no.popFrqAlone]).toEqual([false, true]);
    expect(scores({ ...atRatio(20), otherSourcePlp: "yes" }).popFrqAlone).toBe(false);
    // An answer kept from earlier doesn't apply once POP_FRQ moves off −6.0.
    expect(scores({ ...atRatio(6), otherSourcePlp: "no" }).popFrqAlone).toBe(false);
  });
});

describe("POP_HMZ", () => {
  it("scores homozygotes from the second occurrence, capped at −4", () => {
    // -0 from the formula (−1.0 × 0), which shows as 0.0.
    expect(scores({}, { homozygoteCount: "1" }).popHmzValue).toBeCloseTo(0);
    expect(scores({}, { homozygoteCount: "3" }).popHmzValue).toBe(-2);
    expect(scores({}, { homozygoteCount: "411964" }).popHmzValue).toBe(-4);
    expect(scores({}, {}).popHmzOccurrences).toBeNull();
  });

  it("counts hemizygotes only for X-linked", () => {
    const xlinked = scores({}, { homozygoteCount: "1", hemizygoteCount: "2" }, XLR);
    expect([xlinked.popHmzIncludesHemi, xlinked.popHmzOccurrences, xlinked.popHmzValue]).toEqual([true, 3, -1]);
    const dominant = scores({}, { homozygoteCount: "1", hemizygoteCount: "2" }, AD);
    expect([dominant.popHmzIncludesHemi, dominant.popHmzOccurrences]).toEqual([false, 1]);
  });

  it("has no automatic score without a Table 7 row", () => {
    const mito = scores({}, { homozygoteCount: "3" }, MITO);
    expect([mito.popHmzHasTableRow, mito.popHmzValue]).toEqual([false, null]);
    expect(scores({}, { homozygoteCount: "3", scoringMode: "manual", overrideValue: "-1", rationale: "Per VCEP" }, MITO).popHmzValue).toBe(-1);
  });

  it("is Not Applicable while POP_FRQ classifies alone, whatever its own mode", () => {
    const alone = scores({ ...atRatio(20), otherSourcePlp: "no" }, { homozygoteCount: "3" });
    expect([alone.popHmzStatus, alone.popHmzValue, alone.popHmzEffectiveValue]).toEqual(["na", -2, null]);
    expect(scores({ ...atRatio(20), otherSourcePlp: "yes" }, { homozygoteCount: "3" }).popHmzStatus).toBe("score");
  });

  it("needs a rationale for any non-automatic mode", () => {
    expect(scores({}, { scoringMode: "nd" }).popRationaleMissing).toBe(true);
    expect(scores({}, { scoringMode: "nd", rationale: "Segdup" }).popRationaleMissing).toBe(false);
  });
});

describe("POP subtotal", () => {
  it("adds the two codes and caps at −10", () => {
    expect(scores(atRatio(2), { homozygoteCount: "3" }).popSubtotal).toBe(-3);
    expect(scores({ scoringMode: "manual", overrideValue: "-8", rationale: "x" }, { homozygoteCount: "9" }).popSubtotal).toBe(-10);
    expect(scores({}, { homozygoteCount: "1" }).popSubtotal).toBe(0);
  });

  it("is POP_FRQ alone when it classifies alone", () => {
    expect(scores({ ...atRatio(20), otherSourcePlp: "no" }, { homozygoteCount: "3" }).popSubtotal).toBe(-6);
  });
});

describe("population selectors", () => {
  it("read the store with the record's mode of inheritance", () => {
    const store = makeStore();
    store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
    store.dispatch(setModeOfInheritance(XLR));
    store.dispatch(setPopFrqField({ field: "daft", value: "0.001" }));
    store.dispatch(setPopFrqField({ field: "vbcFaf", value: "0.02" }));
    store.dispatch(setPopHmzField({ field: "hemizygoteCount", value: "3" }));
    let state = store.getState();
    expect(selectPopFrqEffectiveValue(state)).toBe(-6);
    expect(selectPopFrqSuppressesCln(state)).toBe(true);
    expect(selectPopFrqAlone(state)).toBe(false);
    expect(selectPopulationScores(state).popHmzOccurrences).toBe(3);
    store.dispatch(setPopFrqOtherSourcePlp("no"));
    state = store.getState();
    expect(selectPopFrqAlone(state)).toBe(true);
    expect(selectPopulationScores(state)).toBe(selectPopulationScores(state));
  });

  it("list the prototype's auto-reopen inputs, unchanged by unrelated edits", () => {
    const store = makeStore();
    store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
    const before = selectPopulationAutoUnmarkDeps(store.getState());
    expect(before).toHaveLength(10);
    store.dispatch(setModeOfInheritance(AD));
    expect(selectPopulationAutoUnmarkDeps(store.getState())).toBe(before);
    store.dispatch(setPopHmzField({ field: "comment", value: "Checked" }));
    expect(selectPopulationAutoUnmarkDeps(store.getState())).toContain("Checked");
  });
});
