import { describe, expect, it } from "vitest";
import { DEMO_LDH_PREDICTORS, DEMO_RESOLVED_VARIANT, DEMO_TRANSCRIPT_TABLES } from "../../lib/demoData";
import { recordOpened } from "../actions";
import { makeStore } from "../index";
import { ldhFetchSucceeded, transcriptsFetchSucceeded } from "../slices/predictedEffect";
import { displayVariantFrom, headerTitleFor, selectDisplayVariant, selectHeaderTitle } from "./variant";

describe("display variant", () => {
  it("takes the identifiers from the Allele Registry lookup", () => {
    const store = makeStore();
    store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
    expect(selectDisplayVariant(store.getState())).toEqual({
      caid: "CA000072",
      arUrl: "https://reg.clinicalgenome.org/redmine/projects/registry/genboree_registry/by_caid?caid=CA000072",
      clinvarId: "12351",
      clinvarUrl: "https://www.ncbi.nlm.nih.gov/clinvar/variation/12351/",
      rsid: "rs1042522",
      dbsnpUrl: "https://www.ncbi.nlm.nih.gov/snp/rs1042522",
      genomic38: "NC_000017.11:g.7676154G>C",
      genomic37: "NC_000017.10:g.7579472G>C",
      proteinChange: "p.Pro72Arg",
      geneSymbol: "TP53",
    });
  });

  it("is all null before a variant is open", () => {
    const variant = displayVariantFrom(null);
    expect(Object.values(variant).every((value) => value === null)).toBe(true);
    expect(selectDisplayVariant(makeStore().getState())).toEqual(variant);
  });

  it("falls back to LDH for ClinVar and dbSNP, and to the MANE Select transcript for protein and gene", () => {
    const bare = { ...DEMO_RESOLVED_VARIANT, clinvarId: null, clinvarUrl: null, rsid: null, dbsnpUrl: null, proteinChange: null, geneSymbol: null };
    expect(displayVariantFrom(bare)).toMatchObject({ clinvarId: null, rsid: null, proteinChange: null, geneSymbol: null });
    expect(displayVariantFrom(bare, DEMO_TRANSCRIPT_TABLES, DEMO_LDH_PREDICTORS)).toMatchObject({
      clinvarId: "12351",
      clinvarUrl: "https://www.ncbi.nlm.nih.gov/clinvar/variation/12351/",
      rsid: "rs1042522",
      dbsnpUrl: "https://www.ncbi.nlm.nih.gov/snp/rs1042522",
      proteinChange: "p.Pro72Arg",
      geneSymbol: "TP53",
    });
  });

  it("keeps the Allele Registry's values when it has them", () => {
    const ldh = { ...DEMO_LDH_PREDICTORS, clinvar: { ...DEMO_LDH_PREDICTORS.clinvar!, variationId: "999", dbsnpId: "1" } };
    const transcripts = { ...DEMO_TRANSCRIPT_TABLES, geneSymbol: "OTHER" };
    expect(displayVariantFrom(DEMO_RESOLVED_VARIANT, transcripts, ldh)).toEqual(displayVariantFrom(DEMO_RESOLVED_VARIANT));
  });

  it("reads the store's transcript and LDH lookups", () => {
    const store = makeStore();
    store.dispatch(recordOpened({ ...DEMO_RESOLVED_VARIANT, clinvarId: null, clinvarUrl: null, proteinChange: null }));
    store.dispatch(transcriptsFetchSucceeded({ result: DEMO_TRANSCRIPT_TABLES, fetchedAt: 0, genomicHgvs: "x" }));
    store.dispatch(ldhFetchSucceeded({ result: DEMO_LDH_PREDICTORS, fetchedAt: 0, caid: "CA000072", backfilledClinvarId: "12351" }));
    expect(selectDisplayVariant(store.getState())).toMatchObject({ clinvarId: "12351", proteinChange: "p.Pro72Arg" });
  });

  it("turns empty values into null", () => {
    const variant = displayVariantFrom({ ...DEMO_RESOLVED_VARIANT, clinvarId: "", genomicHgvsByBuild: {} });
    expect(variant.clinvarId).toBeNull();
    expect(variant.genomic38).toBeNull();
    expect(variant.genomic37).toBeNull();
  });
});

describe("header title", () => {
  const demo = displayVariantFrom(DEMO_RESOLVED_VARIANT);

  it("prefers the MANE Select transcript's HGVS", () => {
    expect(headerTitleFor(demo, "NM_000546.6(TP53):c.215C>G")).toBe("NM_000546.6(TP53):c.215C>G");
  });

  it("falls back to the CAID, then the gnomAD id, then GRCh38", () => {
    expect(headerTitleFor(demo)).toBe("CA000072");
    expect(headerTitleFor({ ...demo, caid: null })).toBe("17-7676154-G-C");
    const indel = "NC_000017.11:g.7676154_7676155del";
    expect(headerTitleFor({ ...demo, caid: null, genomic38: indel })).toBe(indel);
  });

  it("says when no variant is loaded", () => {
    expect(headerTitleFor(displayVariantFrom(null))).toBe("No variant loaded");
    expect(selectHeaderTitle(makeStore().getState())).toBe("No variant loaded");
  });

  it("titles the open record by its CAID until transcripts load, then by its MANE Select RefSeq transcript", () => {
    const store = makeStore();
    store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
    expect(selectHeaderTitle(store.getState())).toBe("CA000072");
    store.dispatch(transcriptsFetchSucceeded({ result: DEMO_TRANSCRIPT_TABLES, fetchedAt: 0, genomicHgvs: "x" }));
    expect(selectHeaderTitle(store.getState())).toBe("NM_000546.6(TP53):c.215C>G (p.Pro72Arg)");
  });
});
