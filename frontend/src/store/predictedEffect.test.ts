import { describe, expect, it } from "vitest";
import { emptyPeDraft, type FunctionalEvidenceRecord, type InformativeVariantRecord } from "../lib/curationDocument";
import { DEMO_CLINVAR_CODON_VARIANTS, DEMO_LDH_PREDICTORS, DEMO_RESOLVED_VARIANT, DEMO_TRANSCRIPT_TABLES } from "../lib/demoData";
import { recordOpened } from "./actions";
import { makeStore } from "./index";
import { openRecord } from "./openRecord";
import {
  CODON_VARIANTS_NOT_CONNECTED,
  LDH_NOT_CONNECTED,
  TRANSCRIPTS_NOT_CONNECTED,
  chooseMisAaPredictor,
  chooseVariantType,
  confirmSuggestedVariantType,
  confirmVariantTypeSwitch,
  editFunctionalEvidence,
  editInformativeVariant,
  fetchCodonVariants,
  fetchLdhPredictors,
  fetchTranscripts,
  functionalEvidenceLabel,
  startPredictedEffectScoring,
} from "./predictedEffect";
import { selectDisplayVariant, selectHeaderTitle } from "./selectors/variant";
import { selectAuditEntries } from "./slices/audit";
import { selectPeDraft, setPeField, variantTypeSwitchCancelled } from "./slices/predictedEffect";
import { selectVariantHgvs } from "./slices/record";

type Store = ReturnType<typeof makeStore>;

function openDemo(): Store {
  const store = makeStore();
  store.dispatch(openRecord(DEMO_RESOLVED_VARIANT));
  return store;
}

const draft = (store: Store) => selectPeDraft(store.getState());
const pe = (store: Store) => store.getState().predictedEffect;
const actions = (store: Store) => selectAuditEntries(store.getState()).map((e) => e.action);
const lastEntry = (store: Store) => {
  const { action, detail, codes } = selectAuditEntries(store.getState()).at(-1)!;
  return { action, detail, codes };
};

function fxnEntry(overrides: Partial<FunctionalEvidenceRecord> = {}): FunctionalEvidenceRecord {
  return {
    id: "fxn-1",
    kind: "literature",
    pathway: "aa",
    source: "12345",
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

const infEntry = (overrides: Partial<InformativeVariantRecord> = {}): InformativeVariantRecord => ({
  id: "inf-1",
  variantId: "CA123",
  classification: "Pathogenic",
  pathway: "aa",
  aaCategory: "same-codon",
  ...overrides,
});

describe("opening a record", () => {
  it("loads the demo variant's transcripts and predictors, and titles it by its MANE Select transcript", () => {
    const store = openDemo();
    expect(pe(store).transcripts).toMatchObject({ status: "success", data: DEMO_TRANSCRIPT_TABLES, error: "" });
    expect(pe(store).ldh).toMatchObject({ status: "success", data: DEMO_LDH_PREDICTORS, error: "" });
    expect(typeof pe(store).transcripts.fetchedAt).toBe("number");
    expect(selectHeaderTitle(store.getState())).toBe("NM_000546.6(TP53):c.215C>G (p.Pro72Arg)");
    expect(selectVariantHgvs(store.getState())).toBe("NM_000546.6(TP53):c.215C>G (p.Pro72Arg)");
  });

  it("reports that live data isn't connected for any other variant", () => {
    const store = makeStore();
    store.dispatch(
      openRecord({ ...DEMO_RESOLVED_VARIANT, caid: "CA015944", genomicHgvsByBuild: { GRCh38: "NC_000014.9:g.23415228T>C" } }),
    );
    expect(pe(store).transcripts).toMatchObject({ status: "error", error: TRANSCRIPTS_NOT_CONNECTED, data: null });
    expect(pe(store).ldh).toMatchObject({ status: "error", error: LDH_NOT_CONNECTED, data: null });
    expect(actions(store)).not.toContain("Transcript tables fetched via Ensembl VEP");
  });

  it("doesn't query what the variant has no identifier for, but a retry says why", () => {
    const store = makeStore();
    store.dispatch(openRecord({ ...DEMO_RESOLVED_VARIANT, caid: "", genomicHgvsByBuild: {} }));
    expect(pe(store).transcripts.status).toBe("idle");
    expect(pe(store).ldh.status).toBe("idle");
    store.dispatch(fetchTranscripts());
    store.dispatch(fetchLdhPredictors());
    expect(pe(store).transcripts).toMatchObject({ status: "error", error: "No genomic HGVS to look up transcripts for." });
    expect(pe(store).ldh).toMatchObject({ status: "error", error: "No CAID to look up." });
  });

  it("searches ClinVar for the demo variant's codon, and logs how many other variants it found", () => {
    const store = openDemo();
    expect(pe(store).codonVariants).toMatchObject({ status: "success", data: DEMO_CLINVAR_CODON_VARIANTS, error: "" });
    expect(typeof pe(store).codonVariants.fetchedAt).toBe("number");
    const entry = selectAuditEntries(store.getState()).find((e) => e.action === "ClinVar codon search fetched via NCBI E-utilities");
    expect(entry?.detail).toBe("TP53 p.Pro72Arg (17 other variants)");
  });

  it("reports that live ClinVar data isn't connected for any other codon", () => {
    const store = makeStore();
    store.dispatch(openRecord({ ...DEMO_RESOLVED_VARIANT, geneSymbol: "BRCA1", proteinChange: "p.Cys61Gly" }));
    expect(pe(store).codonVariants).toMatchObject({ status: "error", error: CODON_VARIANTS_NOT_CONNECTED, data: null });
    expect(actions(store)).not.toContain("ClinVar codon search fetched via NCBI E-utilities");
  });

  it("waits for the gene and protein change before searching by codon, but a retry says why", () => {
    const store = makeStore();
    store.dispatch(openRecord({ ...DEMO_RESOLVED_VARIANT, caid: "", geneSymbol: null, proteinChange: null, genomicHgvsByBuild: {} }));
    expect(pe(store).codonVariants.status).toBe("idle");
    store.dispatch(fetchCodonVariants());
    expect(pe(store).codonVariants).toMatchObject({
      status: "error",
      error: "Need both a gene symbol and a protein change (e.g. p.Cys141Tyr) to search by codon.",
    });
  });

  it("searches by codon once the MANE Select transcript supplies the protein change", () => {
    const store = makeStore();
    store.dispatch(openRecord({ ...DEMO_RESOLVED_VARIANT, proteinChange: null }));
    expect(selectDisplayVariant(store.getState()).proteinChange).toBe("p.Pro72Arg");
    expect(pe(store).codonVariants).toMatchObject({ status: "success", data: DEMO_CLINVAR_CODON_VARIANTS });
  });

  it("notes the ClinVar ID LDH backfills when the Allele Registry had none, and shows it", () => {
    const store = makeStore();
    store.dispatch(openRecord({ ...DEMO_RESOLVED_VARIANT, clinvarId: null, clinvarUrl: null, rsid: null, dbsnpUrl: null }));
    const ldhEntry = selectAuditEntries(store.getState()).find((e) => e.action === "In silico predictors fetched via ClinGen LDH");
    expect(ldhEntry?.detail).toBe(
      "CAID CA000072 (12 tools); also backfilled ClinVar Variation ID 12351 (Allele Registry hadn't provided one)",
    );
    // The backfilled ID lets ClinVar answer.
    expect(store.getState().clinvar.status).toBe("success");
    expect(selectDisplayVariant(store.getState())).toMatchObject({
      clinvarId: "12351",
      clinvarUrl: "https://www.ncbi.nlm.nih.gov/clinvar/variation/12351/",
      rsid: "rs1042522",
      dbsnpUrl: "https://www.ncbi.nlm.nih.gov/snp/rs1042522",
    });
  });
});

describe("variant type suggestion", () => {
  it("fills in missense from Ensembl VEP when scoring starts, with LDH's REVEL, unconfirmed", () => {
    const store = openDemo();
    expect(draft(store).variantType).toBe("");
    store.dispatch(startPredictedEffectScoring());
    expect(store.getState().status["predicted-effect"].scoringActive).toBe(true);
    expect(draft(store)).toEqual({
      ...emptyPeDraft(),
      variantType: "missense",
      variantTypeAutoFilled: true,
      misAaPredictor: "REVEL",
      misAaPredictorVersion: "2024.07.30",
      misAaScore: "0.368",
    });
    expect(lastEntry(store)).toEqual({
      action: "Variant type suggested",
      detail: "Missense from Ensembl VEP (missense_variant on NM_000546.6) — awaiting curator confirmation",
      codes: "",
    });
    store.dispatch(confirmSuggestedVariantType());
    expect(draft(store).variantTypeAutoFilled).toBe(false);
    expect(lastEntry(store)).toEqual({ action: "Variant type confirmed", detail: "Missense", codes: "" });
  });

  it("fills in the type when transcripts arrive after scoring started, but not before scoring", () => {
    const store = makeStore();
    store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
    store.dispatch(fetchLdhPredictors());
    store.dispatch(fetchTranscripts());
    expect(draft(store).variantType).toBe("");

    const later = makeStore();
    later.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
    later.dispatch(startPredictedEffectScoring());
    expect(draft(later).variantType).toBe("");
    later.dispatch(fetchTranscripts());
    // LDH hasn't answered yet, so REVEL's version and score stay blank.
    expect(draft(later)).toMatchObject({ variantType: "missense", variantTypeAutoFilled: true, misAaScore: "" });
  });

  it("fills in once per session: a type cleared afterwards stays cleared", () => {
    const store = openDemo();
    store.dispatch(startPredictedEffectScoring());
    store.dispatch(chooseVariantType(""));
    store.dispatch(confirmVariantTypeSwitch());
    expect(draft(store).variantType).toBe("");
    store.dispatch(fetchTranscripts());
    expect(draft(store).variantType).toBe("");
  });

  it("fills in after a type the curator chose first is cleared, since nothing was filled in yet", () => {
    const store = makeStore();
    store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
    store.dispatch(startPredictedEffectScoring());
    store.dispatch(chooseVariantType("nonsense"));
    store.dispatch(fetchTranscripts());
    expect(draft(store)).toMatchObject({ variantType: "nonsense", variantTypeAutoFilled: false });
    store.dispatch(chooseVariantType(""));
    store.dispatch(confirmVariantTypeSwitch());
    expect(draft(store)).toMatchObject({ variantType: "missense", variantTypeAutoFilled: true });
  });

  it("starts each scoring session over", () => {
    const store = openDemo();
    store.dispatch(startPredictedEffectScoring());
    store.dispatch(setPeField({ field: "prdComment", value: "typed" }));
    store.dispatch(startPredictedEffectScoring());
    expect(draft(store)).toMatchObject({ variantType: "missense", variantTypeAutoFilled: true, prdComment: "" });
  });
});

describe("choosing the variant type", () => {
  it("applies the first choice at once, prefilling REVEL from LDH for missense", () => {
    const store = makeStore();
    store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
    store.dispatch(fetchLdhPredictors());
    store.dispatch(startPredictedEffectScoring());
    store.dispatch(chooseVariantType("missense"));
    expect(draft(store)).toMatchObject({ variantType: "missense", variantTypeAutoFilled: false, misAaScore: "0.368", misAaPredictorVersion: "2024.07.30" });
    expect(pe(store).pendingVariantType).toBeNull();
  });

  it("asks before switching from one type to another, then clears and logs", () => {
    const store = openDemo();
    store.dispatch(startPredictedEffectScoring());
    store.dispatch(setPeField({ field: "misAaScore", value: "0.9" }));
    store.dispatch(chooseVariantType("nonsense"));
    expect(pe(store).pendingVariantType).toBe("nonsense");
    expect(draft(store)).toMatchObject({ variantType: "missense", misAaScore: "0.9" });

    store.dispatch(variantTypeSwitchCancelled());
    store.dispatch(confirmVariantTypeSwitch());
    expect(draft(store).variantType).toBe("missense");

    store.dispatch(chooseVariantType("nonsense"));
    store.dispatch(confirmVariantTypeSwitch());
    expect(draft(store)).toEqual({ ...emptyPeDraft(), variantType: "nonsense" });
    expect(lastEntry(store)).toEqual({ action: "Variant type changed", detail: "Missense → Nonsense (downstream data cleared)", codes: "" });
  });
});

describe("choosing the missense predictor", () => {
  it("takes the new tool's version and score from LDH, or blanks them", () => {
    const store = openDemo();
    store.dispatch(startPredictedEffectScoring());
    store.dispatch(chooseMisAaPredictor("AlphaMissense"));
    expect(draft(store)).toMatchObject({ misAaPredictor: "AlphaMissense", misAaPredictorVersion: "1.1.1", misAaScore: "0.0724" });
    store.dispatch(chooseMisAaPredictor("MutPred2"));
    expect(draft(store)).toMatchObject({ misAaPredictor: "MutPred2", misAaPredictorVersion: "1.0.0", misAaScore: "0.089" });
    store.dispatch(chooseMisAaPredictor("NotATool"));
    expect(draft(store)).toMatchObject({ misAaPredictor: "NotATool", misAaPredictorVersion: "", misAaScore: "" });
  });
});

describe("editing saved entries", () => {
  it("logs functional evidence edits with the missense pathway's code, else the type's", () => {
    const store = openDemo();
    store.dispatch(startPredictedEffectScoring());
    store.dispatch(editFunctionalEvidence(fxnEntry({ pathway: "splice" })));
    expect(lastEntry(store)).toEqual({ action: "Functional evidence edited", detail: "Literature 12345", codes: "SPL_FXN_" });
    store.dispatch(editFunctionalEvidence(fxnEntry({ pathway: "aa", kind: "mave", source: "urn:mavedb:1" })));
    expect(lastEntry(store)).toMatchObject({ detail: "MAVE urn:mavedb:1", codes: "MIS_FXN_" });

    store.dispatch(chooseVariantType("nonsense"));
    store.dispatch(confirmVariantTypeSwitch());
    store.dispatch(setPeField({ field: "nulNmd", value: "predicted" }));
    store.dispatch(setPeField({ field: "nulAltStart", value: "none" }));
    store.dispatch(editFunctionalEvidence(fxnEntry({ pathway: "", kind: "model-organism", modelOrganism: "Mouse" })));
    expect(lastEntry(store)).toMatchObject({ detail: "Model organism Mouse", codes: "NUL_FXN" });
  });

  it("names model-organism entries by organism, falling back to the source", () => {
    expect(functionalEvidenceLabel(fxnEntry({ kind: "model-organism", modelOrganism: "", source: "PMID 1" }))).toBe("Model organism PMID 1");
  });

  it("logs informative variant edits with the missense pathway's code, else the type's", () => {
    const store = openDemo();
    store.dispatch(startPredictedEffectScoring());
    store.dispatch(editInformativeVariant(infEntry({ pathway: "splice" })));
    expect(lastEntry(store)).toEqual({ action: "Informative variant edited", detail: "CA123", codes: "SPL_INF_" });
    store.dispatch(editInformativeVariant(infEntry()));
    expect(lastEntry(store).codes).toBe("MIS_INF_");

    store.dispatch(chooseVariantType("canonical-splice"));
    store.dispatch(confirmVariantTypeSwitch());
    store.dispatch(editInformativeVariant(infEntry({ pathway: "" })));
    expect(lastEntry(store).codes).toBe("SPL_INF");
  });
});
