import { describe, expect, it } from "vitest";
import {
  emptyCaseControl,
  emptyProbandDraft,
  type FunctionalEvidenceRecord,
  type InformativeVariantRecord,
  type ProbandRecord,
} from "../../lib/curationDocument";
import { DEMO_RESOLVED_VARIANT } from "../../lib/demoData";
import { recordOpened } from "../actions";
import { makeStore } from "../index";
import { caseControlSaved, probandSaved, setCaseControlField } from "../slices/clinical";
import { functionalEvidenceAdded, informativeVariantAdded, setPeField, variantTypeChosen } from "../slices/predictedEffect";
import { functionalEvidenceSourceLabel, recordSourcesFrom, selectRecordCodes, selectRecordSources } from "./auditTrail";

function openDemo() {
  const store = makeStore();
  store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
  return store;
}

function fxn(id: string, overrides: Partial<FunctionalEvidenceRecord>): FunctionalEvidenceRecord {
  return {
    id,
    kind: "literature",
    pathway: "",
    source: "",
    sourcePmidVerifyStatus: "",
    assayId: "",
    functionalReadout: "",
    numBenignControls: "",
    numPathogenicControls: "",
    resultRange: "",
    modelOrganism: "",
    manualPoints: "",
    includeInScore: true,
    comment: "",
    ...overrides,
  };
}

const informative = (id: string, variantId: string): InformativeVariantRecord => ({
  id,
  variantId,
  classification: "Pathogenic",
  pathway: "",
  aaCategory: "",
});

const proband = (id: string, overrides: Partial<ProbandRecord>): ProbandRecord => ({ ...emptyProbandDraft(), id, ...overrides });

const CLINICAL_CODES = ["CLN_UAF", "CLN_ALT", "CLN_CCS", "CLN_DNV", "CLN_AFF", "LOC_PHE", "LOC_SEG"];

describe("record codes", () => {
  it("are Population's and Clinical's before a variant type is chosen", () => {
    expect(selectRecordCodes(openDemo().getState())).toEqual(["POP_FRQ", "POP_HMZ", ...CLINICAL_CODES]);
  });

  it("add the Predicted Effect family's codes for the variant type", () => {
    const store = openDemo();
    store.dispatch(variantTypeChosen({ variantType: "missense", revel: null }));
    expect(selectRecordCodes(store.getState())).toEqual([
      "POP_FRQ",
      "POP_HMZ",
      "MIS_PRD_",
      "SPL_PRD_",
      "SPL_SPA_",
      "MIS_FXN_",
      "SPL_FXN_",
      "MIS_INF_",
      "SPL_INF_",
      ...CLINICAL_CODES,
    ]);

    store.dispatch(variantTypeChosen({ variantType: "nonsense", revel: null }));
    store.dispatch(setPeField({ field: "nulNmd", value: "predicted" }));
    store.dispatch(setPeField({ field: "nulAltStart", value: "none" }));
    expect(selectRecordCodes(store.getState())).toEqual(["POP_FRQ", "POP_HMZ", "NUL_PRD", "NUL_FXN", "NUL_INF", ...CLINICAL_CODES]);
  });
});

describe("record sources", () => {
  it("label functional evidence by kind, once it names a source", () => {
    expect(functionalEvidenceSourceLabel(fxn("a", { kind: "literature", source: "12345678" }))).toBe("Functional evidence — PMID 12345678");
    expect(functionalEvidenceSourceLabel(fxn("b", { kind: "mave", source: "urn:mavedb:00000001-a-1" }))).toBe(
      "Functional evidence — MAVE urn:mavedb:00000001-a-1",
    );
    expect(functionalEvidenceSourceLabel(fxn("c", { kind: "model-organism", modelOrganism: "Mouse" }))).toBe(
      "Functional evidence — Model organism: Mouse",
    );
    expect(functionalEvidenceSourceLabel(fxn("d", { kind: "literature" }))).toBeNull();
    expect(functionalEvidenceSourceLabel(fxn("e", { kind: "model-organism", source: "12345678" }))).toBeNull();
  });

  it("list functional evidence, informative variants, probands and the case-control study, in that order", () => {
    const study = {
      ...emptyCaseControl(),
      source: "Clinical Lab",
      sourceLabName: " GeneDx ",
      saved: true,
    };
    const sources = recordSourcesFrom(
      [fxn("f1", { source: "111" }), fxn("f2", {})],
      [informative("i1", "VCV000012345"), informative("i2", "")],
      [
        proband("p1", { label: "Proband 1", source: "PMID", sourceDetail: { pmid: "222", labName: "", databaseName: "", otherDescription: "" } }),
        proband("p2", { source: "Other", sourceDetail: { pmid: "", labName: "", databaseName: "", otherDescription: "Personal communication" } }),
        proband("p3", { label: "No detail", source: "PMID" }),
      ],
      study,
    );
    expect(sources).toEqual([
      { key: "fxn-f1", label: "Functional evidence — PMID 111" },
      { key: "inf-i1", label: "Informative variant VCV000012345" },
      { key: "proband-0", label: "Proband 1 — PMID 222" },
      { key: "proband-1", label: "Proband — Other: Personal communication" },
      { key: "clncss", label: "Case-Control Study — Clinical Lab: GeneDx" },
    ]);
  });

  it("leave out a case-control study until it's saved", () => {
    const store = openDemo();
    store.dispatch(setCaseControlField({ field: "source", value: "PMID" }));
    store.dispatch(setCaseControlField({ field: "sourcePmid", value: "333" }));
    expect(selectRecordSources(store.getState())).toEqual([]);
    store.dispatch(caseControlSaved({ curatedAtMs: 1, curatedBy: "", updated: false, label: "" }));
    expect(selectRecordSources(store.getState())).toEqual([{ key: "clncss", label: "Case-Control Study — PMID 333" }]);
  });

  it("follow the store", () => {
    const store = openDemo();
    store.dispatch(variantTypeChosen({ variantType: "nonsense", revel: null }));
    store.dispatch(functionalEvidenceAdded(fxn("f1", { kind: "mave", source: "urn:mavedb:1" })));
    store.dispatch(informativeVariantAdded(informative("i1", "CA123")));
    store.dispatch(
      probandSaved({
        proband: proband("p1", { label: "II-1", source: "PMID", sourceDetail: { pmid: "444", labName: "", databaseName: "", otherDescription: "" } }),
        updated: false,
      }),
    );
    expect(selectRecordSources(store.getState()).map((s) => s.label)).toEqual([
      "Functional evidence — MAVE urn:mavedb:1",
      "Informative variant CA123",
      "II-1 — PMID 444",
    ]);
  });
});
