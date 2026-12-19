import { describe, expect, it } from "vitest";
import { emptyProbandDraft, type ProbandRecord } from "../../lib/curationDocument";
import { DEMO_RESOLVED_VARIANT } from "../../lib/demoData";
import { recordOpened } from "../actions";
import { makeStore } from "../index";
import { caseControlSaved, probandSaved, setCaseControlField, setClinicalCodeComment, setEvidenceOverrideStatus } from "../slices/clinical";
import { setPopFrqField, setPopFrqOtherSourcePlp, setPopHmzField } from "../slices/population";
import { setPeField, variantTypeChosen } from "../slices/predictedEffect";
import { setExonPresence, setModeOfInheritance } from "../slices/record";
import {
  SUMMARY_CODES,
  selectSummaryCodes,
  summaryCommentFor,
  summaryScoreState,
  type SummaryComments,
} from "./summary";

const AD = "Autosomal dominant inheritance (HP:0000006)";
const AR = "Autosomal recessive inheritance (HP:0000007)";

function openDemo(moi = AD) {
  const store = makeStore();
  store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
  store.dispatch(setModeOfInheritance(moi));
  store.dispatch(setExonPresence({ value: "all", tabLabel: "Clinical and Locus" }));
  return store;
}

type Store = ReturnType<typeof openDemo>;

const codes = (store: Store) => selectSummaryCodes(store.getState());

// FAF at the given multiple of a 0.001 DAFT (Automatic scoring).
function popFrqAt(store: Store, ratio: number) {
  store.dispatch(setPopFrqField({ field: "daft", value: "0.001" }));
  store.dispatch(setPopFrqField({ field: "vbcFaf", value: String(ratio * 0.001) }));
}

// An affected proband with a phenotype specific for the MDE: CLN_AFF +1.0.
function saveAffected(store: Store, id = "p1") {
  const base = emptyProbandDraft();
  const proband: ProbandRecord = {
    ...base,
    id,
    label: id,
    source: "PMID",
    scoringMode: "affected",
    zygosity: "Heterozygous",
    clnAff: {
      ...base.clnAff,
      phenotypicSpecificity: "Specific for MDE",
      testingRelevance: "All relevant genes for MDE were tested",
      nonGeneticEtiology: "Unlikely",
      variantsOfInterest: "No additional variants of interest identified",
    },
    clnDnv: { ...base.clnDnv, deNovoStatus: "Not de novo" },
    clnTableAtSave: "monoallelic",
  };
  store.dispatch(probandSaved({ proband, updated: false }));
}

describe("summaryScoreState", () => {
  it("puts forced NA ahead of the curator's choice, and that ahead of the score", () => {
    expect(summaryScoreState(2, true, "nd")).toEqual({ type: "na" });
    expect(summaryScoreState(2, true, "score")).toEqual({ type: "na" });
    expect(summaryScoreState(2, false, "nd")).toEqual({ type: "nd" });
    expect(summaryScoreState(2, false, "na")).toEqual({ type: "na" });
    expect(summaryScoreState(2, false, "score")).toEqual({ type: "score", value: 2 });
    expect(summaryScoreState(0, false, "score")).toEqual({ type: "score", value: 0 });
    expect(summaryScoreState(null, false, "score")).toEqual({ type: "notEvaluated" });
  });
});

describe("summaryCommentFor", () => {
  const comments: SummaryComments = {
    popFrq: "frq",
    popHmz: "hmz",
    prd: "prd",
    fxn: "fxn",
    inf: "inf",
    clinical: { CLN_UAF: "uaf", CLN_ALT: "alt", CLN_AFF: "aff", CLN_DNV: "dnv", LOC_PHE: "phe", LOC_SEG: "seg" },
  };

  it("maps each code to the comment the curator entered for it", () => {
    expect(summaryCommentFor("POP_FRQ", comments)).toBe("frq");
    expect(summaryCommentFor("POP_HMZ", comments)).toBe("hmz");
    for (const code of ["MIS_PRD", "CDS_PRD", "NUL_PRD", "SPL_PRD", "SPL_SPA"]) expect(summaryCommentFor(code, comments)).toBe("prd");
    for (const code of ["MIS_FXN", "CDS_FXN", "NUL_FXN", "SPL_FXN"]) expect(summaryCommentFor(code, comments)).toBe("fxn");
    for (const code of ["MIS_INF", "CDS_INF", "NUL_INF", "SPL_INF"]) expect(summaryCommentFor(code, comments)).toBe("inf");
    expect(
      ["CLN_UAF", "CLN_ALT", "CLN_AFF", "CLN_DNV", "LOC_PHE", "LOC_SEG"].map((code) => summaryCommentFor(code, comments)),
    ).toEqual(["uaf", "alt", "aff", "dnv", "phe", "seg"]);
  });

  it("has none for CLN_CCS, LOC, NCG_ and REG_", () => {
    for (const code of ["CLN_CCS", "LOC", "NCG_PRD", "REG_INF"]) expect(summaryCommentFor(code, comments)).toBe("");
  });
});

describe("Summary code table", () => {
  it("lists all 29 SVCv4.0 codes, every one Not Evaluated on a new record", () => {
    const store = openDemo();
    const table = codes(store);
    expect(SUMMARY_CODES).toHaveLength(29);
    expect(Object.keys(table)).toEqual([...SUMMARY_CODES]);
    for (const code of SUMMARY_CODES) expect(table[code]).toEqual({ state: { type: "notEvaluated" }, comment: "" });
  });

  it("shows Population's live scores", () => {
    const store = openDemo();
    popFrqAt(store, 2);
    store.dispatch(setPopHmzField({ field: "homozygoteCount", value: "0" }));
    const table = codes(store);
    expect(table.POP_FRQ.state).toEqual({ type: "score", value: -1 });
    expect(table.POP_HMZ.state.type).toBe("score");
  });

  it("shows Clinical's aggregate, under the curator's ND/NA choice", () => {
    const store = openDemo();
    saveAffected(store);
    expect(codes(store).CLN_AFF.state).toEqual({ type: "score", value: 1 });
    expect(codes(store).CLN_UAF.state).toEqual({ type: "notEvaluated" });

    store.dispatch(setEvidenceOverrideStatus({ code: "CLN_AFF", status: "nd" }));
    expect(codes(store).CLN_AFF.state).toEqual({ type: "nd" });
    store.dispatch(setEvidenceOverrideStatus({ code: "CLN_AFF", status: "na" }));
    expect(codes(store).CLN_AFF.state).toEqual({ type: "na" });
    // Switching back restores the computed score.
    store.dispatch(setEvidenceOverrideStatus({ code: "CLN_AFF", status: "score" }));
    expect(codes(store).CLN_AFF.state).toEqual({ type: "score", value: 1 });
  });

  it("keeps CLN_AFF's value in case-control mode, as the prototype's Summary does", () => {
    const store = openDemo();
    saveAffected(store);
    store.dispatch(setCaseControlField({ field: "caseCount", value: "7" }));
    store.dispatch(setCaseControlField({ field: "cohortSize", value: "2412" }));
    store.dispatch(setCaseControlField({ field: "oddsRatio", value: "18.4" }));
    store.dispatch(setCaseControlField({ field: "ciExcludes1", value: "yes" }));
    store.dispatch(caseControlSaved({ curatedAtMs: 1, curatedBy: "", updated: false, label: "Cohort" }));
    const table = codes(store);
    expect(table.CLN_CCS.state).toEqual({ type: "score", value: 4 });
    expect(table.CLN_AFF.state).toEqual({ type: "score", value: 1 });
  });

  it("makes affected and de novo evidence NA when POP_FRQ is −3.0 or below, whatever the curator chose", () => {
    const store = openDemo();
    saveAffected(store);
    store.dispatch(setEvidenceOverrideStatus({ code: "CLN_AFF", status: "nd" }));
    popFrqAt(store, 6);
    const table = codes(store);
    expect(table.POP_FRQ.state).toEqual({ type: "score", value: -3 });
    expect(table.CLN_AFF.state).toEqual({ type: "na" });
    expect(table.CLN_DNV.state).toEqual({ type: "na" });
    expect(table.LOC_PHE.state.type).not.toBe("na");
  });

  it("makes every code but POP_FRQ NA when POP_FRQ classifies the variant alone", () => {
    const store = openDemo();
    saveAffected(store);
    popFrqAt(store, 20);
    store.dispatch(setPopFrqOtherSourcePlp("no"));
    const table = codes(store);
    expect(table.POP_FRQ.state).toEqual({ type: "score", value: -6 });
    for (const code of SUMMARY_CODES.filter((c) => c !== "POP_FRQ")) expect(table[code].state).toEqual({ type: "na" });

    // "Yes" (a P/LP classification elsewhere) lifts it.
    store.dispatch(setPopFrqOtherSourcePlp("yes"));
    expect(codes(store).POP_HMZ.state).toEqual({ type: "notEvaluated" });
  });

  it("makes CLN_ALT NA for autosomal recessive inheritance even with no evidence", () => {
    expect(codes(openDemo(AR)).CLN_ALT.state).toEqual({ type: "na" });
    expect(codes(openDemo(AD)).CLN_ALT.state).toEqual({ type: "notEvaluated" });
  });

  it("shows the Predicted Effect family's codes for the variant type's sub-path only", () => {
    const store = openDemo();
    store.dispatch(variantTypeChosen({ variantType: "nonsense", revel: null }));
    store.dispatch(setPeField({ field: "nulNmd", value: "predicted" }));
    store.dispatch(setPeField({ field: "nulAltStart", value: "none" }));
    store.dispatch(setPeField({ field: "nulLofMechanism", value: "established" }));
    const table = codes(store);
    expect(table.NUL_PRD.state).toEqual({ type: "score", value: 6 });
    // No informative variants yet: the comparison score is 0.
    expect(table.NUL_INF.state).toEqual({ type: "score", value: 0 });
    for (const code of ["CDS_PRD", "MIS_PRD", "SPL_PRD", "NUL_FXN", "NCG_PRD", "REG_PRD"] as const) {
      expect(table[code].state).toEqual({ type: "notEvaluated" });
    }
  });

  it("shows each comment under its codes", () => {
    const store = openDemo();
    store.dispatch(setPopFrqField({ field: "comment", value: "Absent from gnomAD" }));
    store.dispatch(setPopHmzField({ field: "comment", value: "No homozygotes" }));
    store.dispatch(setPeField({ field: "prdComment", value: "NMD predicted" }));
    store.dispatch(setPeField({ field: "fxnComment", value: "Two assays" }));
    store.dispatch(setPeField({ field: "infComment", value: "Same codon" }));
    store.dispatch(setClinicalCodeComment({ code: "LOC_SEG", value: "Segregates in 2 families" }));
    const table = codes(store);
    expect(table.POP_FRQ.comment).toBe("Absent from gnomAD");
    expect(table.POP_HMZ.comment).toBe("No homozygotes");
    expect([table.NUL_PRD.comment, table.SPL_SPA.comment]).toEqual(["NMD predicted", "NMD predicted"]);
    expect(table.MIS_FXN.comment).toBe("Two assays");
    expect(table.CDS_INF.comment).toBe("Same codon");
    expect(table.LOC_SEG.comment).toBe("Segregates in 2 families");
    expect([table.CLN_CCS.comment, table.LOC.comment, table.REG_PRD.comment]).toEqual(["", "", ""]);
  });
});
