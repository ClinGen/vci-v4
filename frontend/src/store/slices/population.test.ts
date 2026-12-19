import { describe, expect, it } from "vitest";
import { populationDirtyKey } from "../../lib/curationDocument";
import { DEMO_GNOMAD_VARIANT, DEMO_RESOLVED_VARIANT } from "../../lib/demoData";
import type { GnomadVariantData } from "../../lib/gnomadClient";
import { recordOpened } from "../actions";
import { makeStore } from "../index";
import { selectAuditEntries } from "./audit";
import {
  gnomadFetchFailed,
  gnomadFetchNotFound,
  gnomadFetchStarted,
  gnomadFetchSucceeded,
  rationaleSeed,
  selectPopulation,
  selectPopulationDirtyKey,
  setPopFrqField,
  setPopFrqOtherSourcePlp,
  setPopFrqScoringMode,
  setPopHmzField,
  setPopHmzScoringMode,
  setQcFlags,
} from "./population";

const FETCHED_AT = Date.UTC(2026, 11, 18);

function openDemo() {
  const store = makeStore();
  store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
  return store;
}

function population(store: ReturnType<typeof openDemo>) {
  return selectPopulation(store.getState());
}

// The latest audit entries' columns, minus Record created / Opened record.
function logged(store: ReturnType<typeof openDemo>) {
  return selectAuditEntries(store.getState())
    .slice(2)
    .map(({ action, detail, codes }) => ({ action, detail, codes }));
}

function result(overrides: Partial<GnomadVariantData> = {}): GnomadVariantData {
  return { ...DEMO_GNOMAD_VARIANT, ...overrides };
}

describe("population slice: curator input", () => {
  it("starts empty, with automatic scoring and gnomAD as the source", () => {
    const pop = population(openDemo());
    expect(pop.popFrq).toMatchObject({ daft: "", vbcFaf: "", scoringMode: "auto", faSourceOption: "gnomad", qcFlags: [], otherSourcePlp: "" });
    expect(pop.popHmz).toMatchObject({ homozygoteCount: "", scoringMode: "auto", sourceOption: "gnomad" });
    expect(pop.gnomad).toEqual({ variantId: "", status: "idle", data: null, error: "", fetchedAt: null });
    expect(pop.gnomadFetch).toBeNull();
    expect(pop.curatorEdited).toEqual([]);
  });

  it("records only the curator-editable fields as edited, sorted", () => {
    const store = openDemo();
    store.dispatch(setPopFrqField({ field: "daft", value: "0.0001" }));
    store.dispatch(setPopFrqField({ field: "comment", value: "Common" }));
    store.dispatch(setPopHmzField({ field: "hemizygoteCount", value: "2" }));
    store.dispatch(setPopFrqField({ field: "vbcFaf", value: "0.002" }));
    store.dispatch(setPopHmzField({ field: "sourceOption", value: "other" }));
    const pop = population(store);
    expect(pop.popFrq).toMatchObject({ daft: "0.0001", comment: "Common", vbcFaf: "0.002" });
    expect(pop.popHmz).toMatchObject({ hemizygoteCount: "2", sourceOption: "other" });
    expect(pop.curatorEdited).toEqual(["popFrq.vbcFaf", "popHmz.hemizygoteCount"]);
  });

  it("seeds an empty rationale from the QC flags when POP_FRQ leaves Automatic", () => {
    const store = openDemo();
    store.dispatch(setQcFlags(["segdup", "lcr"]));
    store.dispatch(setPopFrqScoringMode("manual"));
    expect(population(store).popFrq).toMatchObject({ scoringMode: "manual", rationale: "Data quality flags: segdup, lcr. " });
    expect(population(store).curatorEdited).toEqual(["popFrq.qcFlags.lcr", "popFrq.qcFlags.segdup", "popFrq.rationale", "popFrq.scoringMode"]);
  });

  it("never overwrites a rationale already written", () => {
    const store = openDemo();
    store.dispatch(setPopFrqField({ field: "rationale", value: "Low coverage" }));
    store.dispatch(setQcFlags(["segdup"]));
    store.dispatch(setPopFrqScoringMode("nd"));
    store.dispatch(setPopFrqScoringMode("auto"));
    expect(population(store).popFrq.rationale).toBe("Low coverage");
  });

  it("seeds POP_HMZ's rationale from POP_FRQ's flags without recording an edit", () => {
    const store = openDemo();
    store.dispatch(setQcFlags(["segdup"]));
    store.dispatch(setPopHmzScoringMode("na"));
    expect(population(store).popHmz).toMatchObject({ scoringMode: "na", rationale: "Data quality flags: segdup. " });
    expect(population(store).curatorEdited).toEqual(["popFrq.qcFlags.segdup"]);
    expect(rationaleSeed([])).toBe("");
  });

  it("records each QC flag the curator toggles, not the untouched ones", () => {
    const store = openDemo();
    store.dispatch(gnomadFetchSucceeded({ result: result({ autoQcFlags: ["lcr", "segdup"] }), fetchedAt: FETCHED_AT }));
    store.dispatch(setQcFlags(["lcr", "fail_interval_qc"]));
    expect(population(store).popFrq.qcFlags).toEqual(["lcr", "fail_interval_qc"]);
    expect(population(store).curatorEdited).toEqual(["popFrq.qcFlags.fail_interval_qc", "popFrq.qcFlags.segdup"]);
  });

  it("logs the ≥15× answer with its outcome", () => {
    const store = openDemo();
    store.dispatch(setPopFrqOtherSourcePlp("no"));
    store.dispatch(setPopFrqOtherSourcePlp("yes"));
    expect(population(store).popFrq.otherSourcePlp).toBe("yes");
    expect(logged(store)).toEqual([
      { action: "POP_FRQ −6.0 decision", detail: "No — not classified P/LP or as a risk allele elsewhere", codes: "POP_FRQ −6.0; all other criteria NA" },
      { action: "POP_FRQ −6.0 decision", detail: "Yes — classified P/LP or as a risk allele by another source", codes: "Fully classify the variant" },
    ]);
  });

  it("snapshots curator input only, not fetched data", () => {
    const store = openDemo();
    store.dispatch(setPopFrqField({ field: "daft", value: "0.001" }));
    const before = selectPopulationDirtyKey(store.getState());
    expect(before).toBe(populationDirtyKey(population(store)));
    store.dispatch(gnomadFetchStarted("17-7676154-G-C"));
    store.dispatch(gnomadFetchFailed("down"));
    expect(selectPopulationDirtyKey(store.getState())).toBe(before);
  });

  it("starts over when another record opens", () => {
    const store = openDemo();
    store.dispatch(setPopFrqField({ field: "vbcFaf", value: "0.1" }));
    store.dispatch(gnomadFetchSucceeded({ result: result(), fetchedAt: FETCHED_AT }));
    store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
    expect(population(store).popFrq.vbcFaf).toBe("");
    expect(population(store).curatorEdited).toEqual([]);
    expect(population(store).gnomad.status).toBe("idle");
  });
});

describe("population slice: gnomAD results", () => {
  it("fills FAF, counts and flags, and keeps the fetch record", () => {
    const store = openDemo();
    store.dispatch(gnomadFetchStarted("17-7676154-G-C"));
    expect(population(store).gnomad).toMatchObject({ variantId: "17-7676154-G-C", status: "loading" });
    store.dispatch(gnomadFetchSucceeded({ result: result({ autoQcFlags: ["segdup"], totalHemi: 3 }), fetchedAt: FETCHED_AT }));
    const pop = population(store);
    expect(pop.popFrq).toMatchObject({ vbcFaf: "0.74639068", qcFlags: ["segdup"] });
    expect(pop.popHmz).toMatchObject({ homozygoteCount: "411964", hemizygoteCount: "3" });
    expect(pop.gnomad).toMatchObject({ status: "success", fetchedAt: FETCHED_AT, error: "" });
    expect(pop.gnomad.data?.variantId).toBe("17-7676154-G-C");
    expect(pop.gnomadFetch).toMatchObject({ provider: "gnomad", datasetId: "gnomad_r4", fetchedAt: FETCHED_AT, grpmaxFaf: "0.74639068", totalHom: 411964 });
    expect(pop.curatorEdited).toEqual([]);
    expect(logged(store)).toEqual([{ action: "gnomAD data fetched", detail: "17-7676154-G-C (gnomad_r4)", codes: "" }]);
  });

  it("leaves the FAF blank when gnomAD computed none", () => {
    const store = openDemo();
    store.dispatch(gnomadFetchSucceeded({ result: result({ grpmaxFaf: null, hasFaf: false }), fetchedAt: FETCHED_AT }));
    expect(population(store).popFrq.vbcFaf).toBe("");
  });

  it("never overwrites what the curator set, and keeps their flag choices on a refetch", () => {
    const store = openDemo();
    store.dispatch(gnomadFetchSucceeded({ result: result({ autoQcFlags: ["lcr", "segdup"] }), fetchedAt: FETCHED_AT }));
    store.dispatch(setPopFrqField({ field: "vbcFaf", value: "0.5" }));
    store.dispatch(setPopHmzField({ field: "homozygoteCount", value: "12" }));
    // Unticks segdup, ticks a Hail-Table-only flag.
    store.dispatch(setQcFlags(["lcr", "fail_interval_qc"]));
    store.dispatch(gnomadFetchSucceeded({ result: result({ autoQcFlags: ["segdup", "non_par"], totalHemi: 1 }), fetchedAt: FETCHED_AT + 1 }));
    const pop = population(store);
    expect(pop.popFrq.vbcFaf).toBe("0.5");
    expect(pop.popHmz.homozygoteCount).toBe("12");
    // Not edited, so refreshed.
    expect(pop.popHmz.hemizygoteCount).toBe("1");
    // lcr is no longer reported and wasn't touched: cleared. segdup stays
    // off (curator's choice), fail_interval_qc stays on, non_par is new.
    expect(pop.popFrq.qcFlags).toEqual(["fail_interval_qc", "non_par"]);
  });

  it("switches POP_FRQ to No FAF on a not-found answer and clears what gnomAD filled", () => {
    const store = openDemo();
    store.dispatch(gnomadFetchSucceeded({ result: result({ autoQcFlags: ["segdup"] }), fetchedAt: FETCHED_AT }));
    store.dispatch(gnomadFetchNotFound({ variantId: "17-7676154-G-C" }));
    const pop = population(store);
    expect(pop.popFrq).toMatchObject({ vbcFaf: "", qcFlags: [], scoringMode: "no_faf", rationale: "Variant not found in gnomAD v4.1.1." });
    expect(pop.popHmz).toMatchObject({ homozygoteCount: "", hemizygoteCount: "" });
    expect(pop.gnomad).toMatchObject({ status: "not-found", data: null, fetchedAt: FETCHED_AT });
    expect(pop.gnomadFetch).toBeNull();
    expect(logged(store).at(-1)).toEqual({
      action: "gnomAD queried — variant not found",
      detail: '17-7676154-G-C (POP_FRQ set to "No FAF available")',
      codes: "",
    });
  });

  it("leaves the curator's mode, rationale, values and flags alone on a not-found answer", () => {
    const store = openDemo();
    store.dispatch(setPopFrqField({ field: "vbcFaf", value: "0.01" }));
    store.dispatch(setPopHmzField({ field: "homozygoteCount", value: "4" }));
    store.dispatch(setQcFlags(["lcr"]));
    store.dispatch(setPopFrqScoringMode("manual"));
    store.dispatch(gnomadFetchNotFound({ variantId: "17-7676154-G-C" }));
    const pop = population(store);
    expect(pop.popFrq).toMatchObject({ vbcFaf: "0.01", qcFlags: ["lcr"], scoringMode: "manual", rationale: "Data quality flags: lcr. " });
    expect(pop.popHmz.homozygoteCount).toBe("4");
  });

  it("doesn't repeat its rationale on a second not-found answer", () => {
    const store = openDemo();
    store.dispatch(gnomadFetchNotFound({ variantId: "1-2-A-G" }));
    expect(population(store).popFrq.rationale).toBe("Variant not found in gnomAD v4.1.1.");
    store.dispatch(gnomadFetchNotFound({ variantId: "1-2-A-G" }));
    expect(population(store).popFrq.rationale).toBe("Variant not found in gnomAD v4.1.1.");
  });

  it("keeps the inputs and the last result when a lookup fails", () => {
    const store = openDemo();
    store.dispatch(gnomadFetchSucceeded({ result: result(), fetchedAt: FETCHED_AT }));
    const before = population(store);
    store.dispatch(gnomadFetchStarted("17-7676154-G-C"));
    store.dispatch(gnomadFetchFailed("Couldn't reach the gnomAD API"));
    const pop = population(store);
    expect(pop.gnomad).toMatchObject({ status: "error", error: "Couldn't reach the gnomAD API", fetchedAt: FETCHED_AT });
    expect(pop.gnomad.data).toBe(before.gnomad.data);
    expect(pop.popFrq).toBe(before.popFrq);
    expect(pop.gnomadFetch).toBe(before.gnomadFetch);
  });
});
