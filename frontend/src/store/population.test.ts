import { describe, expect, it } from "vitest";
import { DEMO_GNOMAD_VARIANT, DEMO_RESOLVED_VARIANT } from "../lib/demoData";
import { makeStore } from "./index";
import { openRecord } from "./openRecord";
import { GNOMAD_NOT_CONNECTED, fetchGnomad } from "./population";
import { selectAuditEntries } from "./slices/audit";
import { selectGnomadLookup, selectPopulation, setPopFrqField } from "./slices/population";

function auditActions(store: ReturnType<typeof makeStore>) {
  return selectAuditEntries(store.getState()).map((e) => e.action);
}

describe("opening a record", () => {
  it("loads the demo variant's gnomAD data into Population", () => {
    const store = makeStore();
    store.dispatch(openRecord(DEMO_RESOLVED_VARIANT));
    const pop = selectPopulation(store.getState());
    expect(pop.gnomad).toMatchObject({ variantId: "17-7676154-G-C", status: "success", data: DEMO_GNOMAD_VARIANT });
    expect(typeof pop.gnomad.fetchedAt).toBe("number");
    expect(pop.popFrq.vbcFaf).toBe("0.74639068");
    expect(pop.popHmz).toMatchObject({ homozygoteCount: "411964", hemizygoteCount: "0" });
    expect(pop.gnomadFetch?.fetchedAt).toBe(pop.gnomad.fetchedAt);
    expect(auditActions(store)).toEqual([
      "Record created",
      "Opened record",
      "gnomAD data fetched",
      "Transcript tables fetched via Ensembl VEP",
      "ClinVar codon search fetched via NCBI E-utilities",
      "In silico predictors fetched via ClinGen LDH",
      "ClinVar data fetched via NCBI E-utilities",
    ]);
  });

  it("doesn't query gnomAD for a variant without a gnomAD-style id", () => {
    const store = makeStore();
    const indel = { ...DEMO_RESOLVED_VARIANT, genomicHgvsByBuild: { GRCh38: "NC_000017.11:g.7676154_7676155del" } };
    store.dispatch(openRecord(indel));
    expect(selectGnomadLookup(store.getState()).status).toBe("idle");
    expect(auditActions(store).filter((action) => action.startsWith("gnomAD"))).toEqual([]);
  });

  it("reports that live data isn't connected for any other variant", () => {
    const store = makeStore();
    store.dispatch(openRecord({ ...DEMO_RESOLVED_VARIANT, genomicHgvsByBuild: { GRCh38: "NC_000014.9:g.23415228T>C" } }));
    expect(selectGnomadLookup(store.getState())).toMatchObject({ variantId: "14-23415228-T-C", status: "error", error: GNOMAD_NOT_CONNECTED, data: null });
  });
});

describe("requerying gnomAD", () => {
  it("refreshes the data but keeps the curator's edits", () => {
    const store = makeStore();
    store.dispatch(openRecord(DEMO_RESOLVED_VARIANT));
    store.dispatch(setPopFrqField({ field: "vbcFaf", value: "0.5" }));
    store.dispatch(fetchGnomad("17-7676154-G-C"));
    expect(selectPopulation(store.getState()).popFrq.vbcFaf).toBe("0.5");
    expect(auditActions(store).filter((a) => a === "gnomAD data fetched")).toHaveLength(2);
  });
});
