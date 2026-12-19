import { describe, expect, it } from "vitest";
import { DEMO_CLINVAR_SUBMISSIONS, DEMO_CLINVAR_SUMMARY, DEMO_RESOLVED_VARIANT } from "../../lib/demoData";
import { recordOpened } from "../actions";
import { makeStore } from "../index";
import { clinvarFetchFailed, clinvarFetchStarted, clinvarFetchSucceeded, selectClinvar } from "./clinvar";

const result = { summary: DEMO_CLINVAR_SUMMARY, submissions: DEMO_CLINVAR_SUBMISSIONS };

function openDemo() {
  const store = makeStore();
  store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
  return store;
}

describe("clinvar slice", () => {
  it("keeps the last successful result when a refetch fails", () => {
    const store = openDemo();
    store.dispatch(clinvarFetchStarted());
    store.dispatch(clinvarFetchSucceeded({ result, fetchedAt: 1, variationId: "12351" }));
    store.dispatch(clinvarFetchStarted());
    store.dispatch(clinvarFetchFailed("NCBI is down"));
    expect(selectClinvar(store.getState())).toEqual({ status: "error", data: result, error: "NCBI is down", fetchedAt: 1 });
  });

  it("clears a successful lookup when another record opens", () => {
    const store = openDemo();
    store.dispatch(clinvarFetchSucceeded({ result, fetchedAt: 1, variationId: "12351" }));
    store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
    expect(selectClinvar(store.getState())).toEqual({ status: "idle", data: null, error: "", fetchedAt: null });
  });
});
