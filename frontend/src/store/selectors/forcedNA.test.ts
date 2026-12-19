import { describe, expect, it } from "vitest";
import { DEMO_RESOLVED_VARIANT } from "../../lib/demoData";
import { recordOpened } from "../actions";
import { makeStore } from "../index";
import { setPopFrqField, setPopFrqOtherSourcePlp } from "../slices/population";
import { setModeOfInheritance } from "../slices/record";
import {
  FORCED_NA_RULES,
  caseControlMakesNA,
  forcedNAReasonFor,
  forcedNARuleFor,
  selectCodeForcedNA,
  selectForcedNAReason,
  selectForcedNARule,
  type ForcedNAContext,
} from "./forcedNA";

const NONE: ForcedNAContext = { popFrqAlone: false, popFrqSuppressesCln: false, popFrqEffectiveValue: null, modeOfInheritance: "" };
const AD = "Autosomal dominant inheritance (HP:0000006)";
const AR = "Autosomal recessive inheritance (HP:0000007)";
const MITO = "Mitochondrial inheritance (HP:0001427)";

describe("forced NA rules", () => {
  it("applies nothing by default", () => {
    for (const code of ["POP_FRQ", "POP_HMZ", "CLN_AFF", "CLN_DNV", "CLN_UAF"]) {
      expect(forcedNARuleFor(code, NONE)).toBeNull();
      expect(forcedNAReasonFor(code, NONE)).toBe("");
    }
  });

  it("makes every code but POP_FRQ NA when POP_FRQ classifies alone", () => {
    const alone = { ...NONE, popFrqAlone: true, popFrqSuppressesCln: true, popFrqEffectiveValue: -6 };
    expect(forcedNARuleFor("POP_FRQ", alone)).toBeNull();
    for (const code of ["POP_HMZ", "CLN_AFF", "CLN_UAF", "MIS_PRD_"]) expect(forcedNARuleFor(code, alone)?.key).toBe("popFrqAlone");
    expect(forcedNAReasonFor("POP_HMZ", alone)).toBe(
      "POP_FRQ is -6.0 and the variant has no P/LP classification elsewhere — per Supplement 3 Figure 1, all other criteria are Not Applicable.",
    );
  });

  it("withdraws CLN_AFF and CLN_DNV only, when POP_FRQ suppresses case evidence", () => {
    const suppressed = { ...NONE, popFrqSuppressesCln: true, popFrqEffectiveValue: -3 };
    expect(forcedNARuleFor("CLN_AFF", suppressed)?.key).toBe("popFrqSuppression");
    expect(forcedNARuleFor("CLN_DNV", suppressed)?.key).toBe("popFrqSuppression");
    for (const code of ["CLN_UAF", "CLN_ALT", "CLN_CCS", "POP_HMZ"]) expect(forcedNARuleFor(code, suppressed)).toBeNull();
    expect(forcedNAReasonFor("CLN_AFF", suppressed)).toBe(
      "POP_FRQ is -3.0 — per Supplement 3 Figure 1, affected and de novo case evidence is Not Applicable at -3.0 or below.",
    );
  });

  it("makes CLN_ALT NA for autosomal recessive and CLN_DNV NA for mitochondrial inheritance", () => {
    const ar = { ...NONE, modeOfInheritance: AR };
    expect(forcedNARuleFor("CLN_ALT", ar)?.key).toBe("altRecessive");
    expect(forcedNAReasonFor("CLN_ALT", ar)).toBe(
      "Per Supplement 4, alternative-cause evidence (CLN_ALT) is not used for autosomal recessive disease entities.",
    );
    for (const code of ["CLN_DNV", "CLN_AFF", "CLN_UAF"]) expect(forcedNARuleFor(code, ar)).toBeNull();

    const mito = { ...NONE, modeOfInheritance: MITO };
    expect(forcedNARuleFor("CLN_DNV", mito)?.key).toBe("dnvMitochondrial");
    expect(forcedNAReasonFor("CLN_DNV", mito)).toBe("Per Supplement 4, de novo evidence (CLN_DNV) is not used for mitochondrial inheritance.");
    expect(forcedNARuleFor("CLN_ALT", mito)).toBeNull();

    expect(forcedNARuleFor("CLN_ALT", { ...NONE, modeOfInheritance: AD })).toBeNull();
  });

  it("reports POP_FRQ's rules ahead of the inheritance rules", () => {
    expect(FORCED_NA_RULES.map((r) => r.key)).toEqual(["popFrqAlone", "popFrqSuppression", "altRecessive", "dnvMitochondrial"]);
    expect(forcedNARuleFor("CLN_DNV", { ...NONE, modeOfInheritance: MITO, popFrqSuppressesCln: true, popFrqEffectiveValue: -3 })?.key).toBe(
      "popFrqSuppression",
    );
    expect(forcedNARuleFor("CLN_ALT", { ...NONE, modeOfInheritance: AR, popFrqAlone: true })?.key).toBe("popFrqAlone");
  });
});

describe("case-control mode", () => {
  it("makes the counting codes NA only for positive CLN_CCS points", () => {
    for (const code of ["CLN_AFF", "CLN_UAF", "CLN_ALT"]) {
      expect(caseControlMakesNA(code, 4)).toBe(true);
      expect(caseControlMakesNA(code, 0)).toBe(false);
      expect(caseControlMakesNA(code, null)).toBe(false);
    }
    for (const code of ["CLN_DNV", "CLN_CCS", "LOC_PHE", "LOC"]) expect(caseControlMakesNA(code, 4)).toBe(false);
  });
});

describe("forced NA selectors", () => {
  it("follow POP_FRQ in the store", () => {
    const store = makeStore();
    store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
    store.dispatch(setModeOfInheritance(AD));
    expect(selectCodeForcedNA(store.getState(), "CLN_AFF")).toBe(false);

    store.dispatch(setPopFrqField({ field: "daft", value: "0.001" }));
    store.dispatch(setPopFrqField({ field: "vbcFaf", value: "0.02" }));
    expect(selectForcedNARule(store.getState(), "CLN_AFF")).toBe("popFrqSuppression");
    expect(selectForcedNARule(store.getState(), "POP_HMZ")).toBeNull();
    expect(selectForcedNAReason(store.getState(), "CLN_DNV")).toContain("POP_FRQ is -6.0 —");

    store.dispatch(setPopFrqOtherSourcePlp("no"));
    expect(selectForcedNARule(store.getState(), "POP_HMZ")).toBe("popFrqAlone");
    expect(selectCodeForcedNA(store.getState(), "POP_FRQ")).toBe(false);
  });

  it("follow the record's mode of inheritance", () => {
    const store = makeStore();
    store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
    store.dispatch(setModeOfInheritance(AR));
    expect(selectForcedNARule(store.getState(), "CLN_ALT")).toBe("altRecessive");
    store.dispatch(setModeOfInheritance(MITO));
    expect(selectCodeForcedNA(store.getState(), "CLN_ALT")).toBe(false);
    expect(selectForcedNAReason(store.getState(), "CLN_DNV")).toContain("mitochondrial");
  });
});
