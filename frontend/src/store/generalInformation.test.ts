import { describe, expect, it } from "vitest";
import { DEMO_CLINVAR_SUBMISSIONS, DEMO_CLINVAR_SUMMARY, DEMO_RESOLVED_VARIANT } from "../lib/demoData";
import { ALLELE_REGISTRY_NOT_CONNECTED, CLINVAR_NOT_CONNECTED, fetchClinvar, requeryAlleleRegistry } from "./generalInformation";
import { makeStore } from "./index";
import { openRecord } from "./openRecord";
import { selectAuditEntries } from "./slices/audit";
import { selectClinvar } from "./slices/clinvar";
import { selectAlleleRegistryLookup, selectResolvedVariant, selectVariantHgvs, setVariantHgvs, variantResolved } from "./slices/record";

type Store = ReturnType<typeof makeStore>;

const entriesNamed = (store: Store, action: string) => selectAuditEntries(store.getState()).filter((e) => e.action === action);

describe("ClinVar lookup", () => {
  it("loads the demo variant's summary and submissions when the record opens, and logs it", () => {
    const store = makeStore();
    store.dispatch(openRecord(DEMO_RESOLVED_VARIANT));
    const clinvar = selectClinvar(store.getState());
    expect(clinvar).toMatchObject({ status: "success", error: "", data: { summary: DEMO_CLINVAR_SUMMARY, submissions: DEMO_CLINVAR_SUBMISSIONS } });
    expect(typeof clinvar.fetchedAt).toBe("number");
    expect(entriesNamed(store, "ClinVar data fetched via NCBI E-utilities").map((e) => e.detail)).toEqual([
      "Variation ID 12351 (7 germline submissions)",
    ]);
  });

  it("reports that live data isn't connected for any other variant", () => {
    const store = makeStore();
    store.dispatch(openRecord({ ...DEMO_RESOLVED_VARIANT, clinvarId: "177629" }));
    expect(selectClinvar(store.getState())).toMatchObject({ status: "error", error: CLINVAR_NOT_CONNECTED, data: null });
  });

  it("waits for a Variation ID, but a requery says why", () => {
    const store = makeStore();
    // No ClinVar ID from the Registry, and no CAID for the Linked Data Hub
    // to backfill one from.
    store.dispatch(openRecord({ ...DEMO_RESOLVED_VARIANT, caid: "", clinvarId: null, clinvarUrl: null }));
    expect(selectClinvar(store.getState()).status).toBe("idle");
    store.dispatch(fetchClinvar());
    expect(selectClinvar(store.getState())).toMatchObject({ status: "error", error: "No ClinVar Variation ID to look up." });
  });

  it("refetches on requery, and keeps the last result through a failed one", () => {
    const store = makeStore();
    store.dispatch(openRecord(DEMO_RESOLVED_VARIANT));
    store.dispatch(fetchClinvar());
    expect(entriesNamed(store, "ClinVar data fetched via NCBI E-utilities")).toHaveLength(2);
    store.dispatch(variantResolved({ resolved: { ...DEMO_RESOLVED_VARIANT, clinvarId: "177629" }, fetchedAt: 1 }));
    store.dispatch(fetchClinvar());
    expect(selectClinvar(store.getState())).toMatchObject({ status: "error", error: CLINVAR_NOT_CONNECTED });
    expect(selectClinvar(store.getState()).data?.summary).toEqual(DEMO_CLINVAR_SUMMARY);
  });
});

describe("Allele Registry requery", () => {
  it("opens with the lookup the variant search ran, succeeded when the record opened", () => {
    const store = makeStore();
    store.dispatch(openRecord(DEMO_RESOLVED_VARIANT));
    const lookup = selectAlleleRegistryLookup(store.getState());
    expect(lookup).toMatchObject({ status: "success", error: "" });
    expect(lookup.fetchedAt).toBe(Date.parse(selectAuditEntries(store.getState())[1].at));
  });

  it("resolves the demo variant again, restores its title and logs it", () => {
    const store = makeStore();
    store.dispatch(openRecord(DEMO_RESOLVED_VARIANT));
    store.dispatch(setVariantHgvs("something else"));
    store.dispatch(requeryAlleleRegistry());
    expect(selectAlleleRegistryLookup(store.getState()).status).toBe("success");
    expect(selectResolvedVariant(store.getState())).toEqual(DEMO_RESOLVED_VARIANT);
    expect(selectVariantHgvs(store.getState())).toBe(DEMO_RESOLVED_VARIANT.communityStandardTitle);
    expect(entriesNamed(store, "Variant resolved via ClinGen Allele Registry").map((e) => e.detail)).toEqual(["CA000072 (ClinVar 12351)"]);
  });

  it("reports that live data isn't connected for any other variant, keeping the variant", () => {
    const store = makeStore();
    const other = { ...DEMO_RESOLVED_VARIANT, caid: "CA015944" };
    store.dispatch(openRecord(other));
    store.dispatch(requeryAlleleRegistry());
    expect(selectAlleleRegistryLookup(store.getState())).toMatchObject({ status: "error", error: ALLELE_REGISTRY_NOT_CONNECTED });
    expect(selectResolvedVariant(store.getState())).toEqual(other);
  });
});
