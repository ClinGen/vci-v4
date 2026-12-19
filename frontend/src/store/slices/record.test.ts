import { describe, expect, it } from "vitest";
import { DEMO_RESOLVED_VARIANT } from "../../lib/demoData";
import type { ResolvedVariant } from "../../lib/variantResolver";
import { recordOpened } from "../actions";
import { makeStore } from "../index";
import {
  selectCriteriaDoc,
  selectDiseaseTerm,
  selectExonPresence,
  selectExonPresenceSetOn,
  selectInheritanceSet,
  selectModeOfInheritance,
  selectResolvedVariant,
  selectVariantHgvs,
  setCriteriaDoc,
  setDiseaseTerm,
  setExonPresence,
  setModeOfInheritance,
  setOtherInheritanceText,
  setVariantHgvs,
} from "./record";

function openDemo() {
  const store = makeStore();
  store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
  return store;
}

describe("record slice", () => {
  it("opens with the resolved variant and empty curator inputs", () => {
    const state = openDemo().getState();
    expect(selectResolvedVariant(state)).toEqual(DEMO_RESOLVED_VARIANT);
    expect(state.record).toMatchObject({
      condition: { label: "", mondoId: null },
      specification: { svcVersion: "4.0", criteriaDocId: "" },
      modeOfInheritance: { value: "", otherText: "" },
      exonPresence: "",
      exonPresenceSetOn: "",
    });
  });

  it.each<[string, Partial<ResolvedVariant>, string]>([
    ["the Registry title", {}, "NM_000546.6(TP53):c.215C>G (p.Pro72Arg)"],
    ["GRCh38 without a title", { communityStandardTitle: null }, "NC_000017.11:g.7676154G>C"],
    ["the CAID without either", { communityStandardTitle: null, genomicHgvsByBuild: {} }, "CA000072"],
  ])("titles the variant with %s", (_case, overrides, title) => {
    const store = makeStore();
    store.dispatch(recordOpened({ ...DEMO_RESOLVED_VARIANT, ...overrides }));
    expect(selectVariantHgvs(store.getState())).toBe(title);
  });

  it("sets the record's inputs", () => {
    const store = openDemo();
    store.dispatch(setVariantHgvs("NM_000546.6(TP53):c.215C>G"));
    store.dispatch(setDiseaseTerm("Li-Fraumeni syndrome"));
    store.dispatch(setModeOfInheritance("Autosomal dominant"));
    store.dispatch(setCriteriaDoc("cspec-1"));
    const state = store.getState();
    expect(selectVariantHgvs(state)).toBe("NM_000546.6(TP53):c.215C>G");
    expect(selectDiseaseTerm(state)).toBe("Li-Fraumeni syndrome");
    expect(selectModeOfInheritance(state)).toEqual({ value: "Autosomal dominant", otherText: "" });
    expect(selectCriteriaDoc(state)).toBe("cspec-1");
  });

  it("gates scoring on mode of inheritance, with free text for Other", () => {
    const store = openDemo();
    expect(selectInheritanceSet(store.getState())).toBe(false);
    store.dispatch(setModeOfInheritance("  "));
    expect(selectInheritanceSet(store.getState())).toBe(false);
    store.dispatch(setModeOfInheritance("Other"));
    expect(selectInheritanceSet(store.getState())).toBe(false);
    store.dispatch(setOtherInheritanceText("Digenic"));
    expect(selectInheritanceSet(store.getState())).toBe(true);
    store.dispatch(setModeOfInheritance("Autosomal recessive"));
    store.dispatch(setOtherInheritanceText(""));
    expect(selectInheritanceSet(store.getState())).toBe(true);
  });

  it("records which tab answered exon presence, and forgets it when cleared", () => {
    const store = openDemo();
    store.dispatch(setExonPresence({ value: "most", tabLabel: "Predicted Effect" }));
    expect(selectExonPresence(store.getState())).toBe("most");
    expect(selectExonPresenceSetOn(store.getState())).toBe("Predicted Effect");
    store.dispatch(setExonPresence({ value: "", tabLabel: "Clinical and Locus" }));
    expect(selectExonPresence(store.getState())).toBe("");
    expect(selectExonPresenceSetOn(store.getState())).toBe("");
  });

  it("resets when another record opens", () => {
    const store = openDemo();
    store.dispatch(setDiseaseTerm("Li-Fraumeni syndrome"));
    store.dispatch(setExonPresence({ value: "all", tabLabel: "Predicted Effect" }));
    store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
    expect(selectDiseaseTerm(store.getState())).toBe("");
    expect(selectExonPresence(store.getState())).toBe("");
  });
});
