import { afterEach, describe, expect, it, vi } from "vitest";
import { lookUpVariant, parseVariantQuery, resolveVariantByCaid, resolveVariantsByClinvarId, VariantResolverError } from "./variantResolver";

// Trimmed from the Allele Registry's real record for CA015944.
const RECORD = {
  "@id": "http://reg.genome.network/allele/CA015944",
  communityStandardTitle: ["NM_000257.4(MYH7):c.5326A>G (p.Ser1776Gly)"],
  externalRecords: {
    ClinVarVariations: [{ variationId: 177629 }],
    ClinVarAlleles: [{ alleleId: 175442, preferredName: "NM_000257.4(MYH7):c.5326A>G (p.Ser1776Gly)" }],
    dbSNP: [{ rs: 369437262 }],
  },
  genomicAlleles: [
    { referenceGenome: "GRCh38", hgvs: ["NC_000014.9:g.23415228T>C"] },
    { referenceGenome: "GRCh37", hgvs: ["NC_000014.8:g.23884437T>C"] },
    { referenceGenome: null, hgvs: ["NG_007884.1:g.25434A>G"] },
  ],
};

function answer(status: number, body: unknown = {}) {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("resolveVariantByCaid", () => {
  it("asks our API, not the Registry", async () => {
    const fetchMock = answer(200, RECORD);
    await resolveVariantByCaid(" ca015944 ");
    expect(fetchMock).toHaveBeenCalledWith("/api/external/allele-registry/CA015944", expect.anything());
  });

  it("extracts the IDs the app needs", async () => {
    answer(200, RECORD);
    const variant = await resolveVariantByCaid("CA015944");
    expect(variant).toMatchObject({
      caid: "CA015944",
      clinvarId: "177629",
      clinvarUrl: "https://www.ncbi.nlm.nih.gov/clinvar/variation/177629/",
      clinvarPreferredName: "NM_000257.4(MYH7):c.5326A>G (p.Ser1776Gly)",
      communityStandardTitle: "NM_000257.4(MYH7):c.5326A>G (p.Ser1776Gly)",
      geneSymbol: "MYH7",
      proteinChange: "p.Ser1776Gly",
      rsid: "rs369437262",
      genomicHgvsByBuild: { GRCh38: "NC_000014.9:g.23415228T>C", GRCh37: "NC_000014.8:g.23884437T>C" },
    });
  });

  it("handles a record with no ClinVar or dbSNP entries", async () => {
    answer(200, { ...RECORD, externalRecords: {} });
    const variant = await resolveVariantByCaid("CA015944");
    expect(variant).toMatchObject({ clinvarId: null, clinvarUrl: null, rsid: null, geneSymbol: "MYH7" });
  });

  it.each([
    ["CA0x", "doesn't look like a CAID"],
    ["", "Enter a ClinGen Allele Registry CAID"],
  ])("rejects %j without calling the API", async (input, message) => {
    const fetchMock = answer(200, RECORD);
    await expect(resolveVariantByCaid(input)).rejects.toThrow(message);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [404, "wasn't found in the ClinGen Allele Registry"],
    [502, "didn't respond"],
    [500, "HTTP 500"],
  ])("explains an HTTP %i from the API", async (status, message) => {
    answer(status);
    await expect(resolveVariantByCaid("CA015944")).rejects.toThrow(message);
  });

  it("explains when the API can't be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(resolveVariantByCaid("CA015944")).rejects.toThrow(VariantResolverError);
  });
});

describe("parseVariantQuery", () => {
  it.each([
    ["CA015944", { kind: "caid", caid: "CA015944" }],
    [" ca015944 ", { kind: "caid", caid: "CA015944" }],
    ["VCV000177629", { kind: "clinvar", variationId: "177629" }],
    ["vcv000177629.5", { kind: "clinvar", variationId: "177629" }],
    ["177629", { kind: "clinvar", variationId: "177629" }],
    ["000177629", { kind: "clinvar", variationId: "177629" }],
  ])("reads %j", (input, query) => {
    expect(parseVariantQuery(input)).toEqual(query);
  });

  it.each([
    ["", "Enter a CAID"],
    ["   ", "Enter a CAID"],
    ["rs1042522", "isn't a CAID or a ClinVar Variation ID"],
    ["177629.5", "isn't a CAID or a ClinVar Variation ID"], // a version needs the VCV prefix
    ["VCV", "isn't a CAID or a ClinVar Variation ID"],
    ["0", "isn't a CAID or a ClinVar Variation ID"],
    ["1234567890123", "isn't a CAID or a ClinVar Variation ID"],
    ["\u0661\u0662", "isn't a CAID or a ClinVar Variation ID"],
  ])("rejects %j", (input, message) => {
    expect(() => parseVariantQuery(input)).toThrow(message);
  });
});

describe("resolveVariantsByClinvarId", () => {
  it("asks our API and resolves every record it returns", async () => {
    const other = { ...RECORD, "@id": "http://reg.genome.network/allele/CA000001" };
    const fetchMock = answer(200, [RECORD, other]);
    const variants = await resolveVariantsByClinvarId("177629");
    expect(fetchMock).toHaveBeenCalledWith("/api/external/allele-registry/by-clinvar/177629", expect.anything());
    expect(variants.map((v) => v.caid)).toEqual(["CA015944", "CA000001"]);
    expect(variants[0]).toMatchObject({ caid: "CA015944", clinvarId: "177629", geneSymbol: "MYH7", proteinChange: "p.Ser1776Gly" });
  });

  it.each([
    [404, "No ClinGen Allele Registry record has ClinVar Variation ID 177629"],
    [502, "didn't respond"],
  ])("explains an HTTP %i from the API", async (status, message) => {
    answer(status);
    await expect(resolveVariantsByClinvarId("177629")).rejects.toThrow(message);
  });

  it("rejects a record without a CAID", async () => {
    answer(200, [{ ...RECORD, "@id": undefined }]);
    await expect(resolveVariantsByClinvarId("177629")).rejects.toThrow("without a CAID");
  });
});

describe("lookUpVariant", () => {
  it("looks up a CAID", async () => {
    const fetchMock = answer(200, RECORD);
    expect((await lookUpVariant("CA015944")).map((v) => v.caid)).toEqual(["CA015944"]);
    expect(fetchMock).toHaveBeenCalledWith("/api/external/allele-registry/CA015944", expect.anything());
  });

  it("looks up a ClinVar Variation ID", async () => {
    const fetchMock = answer(200, [RECORD]);
    expect((await lookUpVariant("VCV000177629.5")).map((v) => v.caid)).toEqual(["CA015944"]);
    expect(fetchMock).toHaveBeenCalledWith("/api/external/allele-registry/by-clinvar/177629", expect.anything());
  });

  it("rejects other input without calling the API", async () => {
    const fetchMock = answer(200, RECORD);
    await expect(lookUpVariant("BRCA1")).rejects.toThrow(VariantResolverError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
