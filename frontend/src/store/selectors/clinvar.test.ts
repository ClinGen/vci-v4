import { describe, expect, it } from "vitest";
import type { ClinVarGermlineSubmission } from "../../lib/clinvarClient";
import { DEMO_CLINVAR_SUBMISSIONS, DEMO_CLINVAR_SUMMARY, DEMO_RESOLVED_VARIANT } from "../../lib/demoData";
import { recordOpened } from "../actions";
import { makeStore } from "../index";
import { openRecord } from "../openRecord";
import { clinvarFetchSucceeded } from "../slices/clinvar";
import {
  defaultVisibleInterpretationCount,
  evaluatedYear,
  selectClinvarCitedPmids,
  selectClinvarLookup,
  selectGermlineInterpretations,
  submissionSummaryRows,
} from "./clinvar";

function submission(overrides: Partial<ClinVarGermlineSubmission> = {}): ClinVarGermlineSubmission {
  return {
    classification: "Benign",
    reviewStatus: "criteria provided, single submitter",
    lastEvaluated: "2020-01-01",
    assertionMethod: null,
    condition: null,
    conditionSource: null,
    modeOfInheritance: null,
    citedPmids: [],
    submitter: "Lab",
    accession: "SCV000000001.1",
    ...overrides,
  };
}

describe("selectClinvarLookup", () => {
  it("serves the demo summary once the demo record has opened", () => {
    const store = makeStore();
    store.dispatch(openRecord(DEMO_RESOLVED_VARIANT));
    expect(selectClinvarLookup(store.getState())).toEqual({ status: "success", summary: DEMO_CLINVAR_SUMMARY });
    expect(selectClinvarLookup(store.getState()).summary?.classification).toBe("Benign");
  });

  it("reads as not fetched before the lookup runs", () => {
    const store = makeStore();
    store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
    expect(selectClinvarLookup(store.getState())).toEqual({ status: "idle", summary: null });
  });

  it("returns the same object until the lookup changes", () => {
    const store = makeStore();
    store.dispatch(openRecord(DEMO_RESOLVED_VARIANT));
    expect(selectClinvarLookup(store.getState())).toBe(selectClinvarLookup(store.getState()));
  });
});

describe("selectGermlineInterpretations", () => {
  it("lists the fetched submissions, or nothing before there are any", () => {
    const store = makeStore();
    store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
    expect(selectGermlineInterpretations(store.getState())).toEqual([]);
    store.dispatch(openRecord(DEMO_RESOLVED_VARIANT));
    expect(selectGermlineInterpretations(store.getState())).toEqual(DEMO_CLINVAR_SUBMISSIONS);
  });
});

describe("selectClinvarCitedPmids", () => {
  it("collects every cited PMID once", () => {
    const store = makeStore();
    store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
    store.dispatch(
      clinvarFetchSucceeded({
        result: {
          summary: DEMO_CLINVAR_SUMMARY,
          submissions: [submission({ citedPmids: ["111", "222"] }), submission({ citedPmids: ["222", "333"] })],
        },
        fetchedAt: 1,
        variationId: "12351",
      }),
    );
    expect(selectClinvarCitedPmids(store.getState())).toEqual(["111", "222", "333"]);
  });
});

describe("Germline Interpretations helpers", () => {
  it("reads the year from ClinVar's dates and display dates", () => {
    expect(evaluatedYear("2017-08-18")).toBe(2017);
    expect(evaluatedYear("Aug 18, 2017")).toBe(2017);
    expect(evaluatedYear("2025/12/05 00:00")).toBe(2025);
    expect(evaluatedYear(null)).toBeNull();
  });

  it("shows every submission from 2023 on, or the newest three, whichever is more", () => {
    expect(defaultVisibleInterpretationCount(DEMO_CLINVAR_SUBMISSIONS)).toBe(3);
    const recent = ["2026-01-01", "2025-06-01", "2024-03-01", "2023-01-15", "2022-12-31"].map((d) => submission({ lastEvaluated: d }));
    expect(defaultVisibleInterpretationCount(recent)).toBe(4);
    expect(defaultVisibleInterpretationCount([])).toBe(3);
  });

  it("tallies classifications ignoring case, five tiers first in order, then others as first seen", () => {
    const rows = [
      submission({ classification: "Benign" }),
      submission({ classification: "Conflicting classifications of pathogenicity" }),
      submission({ classification: "uncertain significance" }),
      submission({ classification: "Uncertain Significance" }),
      submission({ classification: "Pathogenic/Likely pathogenic" }),
      submission({ classification: "Pathogenic" }),
      submission({ classification: "" }),
    ];
    expect(submissionSummaryRows(rows)).toEqual([
      ["Pathogenic", 1],
      ["Uncertain significance", 2],
      ["Benign", 1],
      ["Conflicting classifications of pathogenicity", 1],
      ["Pathogenic/Likely pathogenic", 1],
      ["Not provided", 1],
    ]);
  });

  it("counts the demo submissions, not the summary's total", () => {
    expect(submissionSummaryRows(DEMO_CLINVAR_SUBMISSIONS)).toEqual([["Benign", 7]]);
  });
});
