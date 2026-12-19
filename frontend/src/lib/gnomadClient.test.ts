import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AUTO_DETECTABLE_QC_FLAGS,
  FAF_QC_FLAGS,
  GnomadFetchError,
  fafQcFlagLabel,
  fetchGnomadVariant,
  genomicHgvsToGnomadId,
  gnomadDatasetLabel,
  gnomadRegionUrl,
  hasAc0,
  isNonPar,
  variantChromosome,
  type GnomadSequencingType,
} from "./gnomadClient";

function answer(status: number, body: unknown) {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status })));
}

function sequencing(overrides: Partial<GnomadSequencingType> = {}): GnomadSequencingType {
  return {
    ac: 10,
    an: 1000,
    homozygote_count: 0,
    hemizygote_count: 0,
    faf95: { popmax: 0.004 },
    filters: [],
    flags: [],
    populations: [],
    ...overrides,
  };
}

function variantBody(variantId: string, exome: GnomadSequencingType | null, genome: GnomadSequencingType | null, flags: string[] = []) {
  return { data: { variant: { variant_id: variantId, rsids: [], flags, exome, genome } } };
}

async function fetchError(): Promise<GnomadFetchError> {
  try {
    await fetchGnomadVariant("1-99999999-A-T");
  } catch (err) {
    return err as GnomadFetchError;
  }
  throw new Error("expected fetchGnomadVariant to throw");
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("gnomAD ids and links", () => {
  it("converts a GRCh38 substitution to gnomAD's id", () => {
    expect(genomicHgvsToGnomadId("NC_000017.11:g.7676154G>C")).toBe("17-7676154-G-C");
    expect(genomicHgvsToGnomadId("NC_000023.11:g.154531452G>A")).toBe("X-154531452-G-A");
    expect(genomicHgvsToGnomadId("NC_000017.11:g.7676154_7676155del")).toBeNull();
    expect(genomicHgvsToGnomadId(null)).toBeNull();
  });

  it("links the region ±100 bp around the variant", () => {
    expect(gnomadRegionUrl("17-7676154-G-C")).toBe("https://gnomad.broadinstitute.org/region/17-7676054-7676254?dataset=gnomad_r4");
    expect(gnomadRegionUrl("1-50-AT-A")).toBe("https://gnomad.broadinstitute.org/region/1-1-151?dataset=gnomad_r4");
    expect(gnomadRegionUrl("")).toBeNull();
  });

  it("labels the dataset and reads the chromosome", () => {
    expect(gnomadDatasetLabel("gnomad_r4")).toBe("gnomAD v4.1.1");
    expect(gnomadDatasetLabel("gnomad_r3")).toBe("gnomad_r3");
    expect(variantChromosome("chrX-100-A-G")).toBe("X");
    expect(variantChromosome("")).toBeNull();
  });

  it("finds variants outside the pseudoautosomal regions", () => {
    expect(isNonPar("X-154531452-G-A")).toBe(true);
    expect(isNonPar("X-2781479-G-A")).toBe(false); // last base of PAR1
    expect(isNonPar("X-2781480-G-A")).toBe(true);
    expect(isNonPar("Y-56887903-G-A")).toBe(false); // first base of PAR2
    expect(isNonPar("17-7676154-G-C")).toBe(false);
  });
});

describe("FAF QC flags", () => {
  it("offers the region flags gnomAD publishes, minus the capture regions, plus AC0", () => {
    expect(FAF_QC_FLAGS.map((f) => f.key)).toEqual(["non_par", "lcr", "segdup", "fail_interval_qc", "ac0"]);
    expect(AUTO_DETECTABLE_QC_FLAGS).toEqual(["non_par", "lcr", "segdup", "ac0"]);
    expect(fafQcFlagLabel("segdup")).toBe("Segmental duplication");
    expect(fafQcFlagLabel("unknown")).toBe("unknown");
    expect(hasAc0(["AC0", "AS_VQSR"])).toBe(true);
    expect(hasAc0(null)).toBe(false);
  });
});

describe("fetchGnomadVariant errors", () => {
  it("reports 'Variant not found' as an answer, not a failure", async () => {
    answer(200, { data: { variant: null }, errors: [{ message: "Variant not found" }] });
    const err = await fetchError();
    expect(err).toBeInstanceOf(GnomadFetchError);
    expect(err.kind).toBe("not-found");
    expect(err.isNotFound).toBe(true);
  });

  it("treats an empty result as not found too", async () => {
    answer(200, { data: { variant: null } });
    expect((await fetchError()).kind).toBe("not-found");
  });

  it("tells GraphQL, HTTP and network failures apart", async () => {
    answer(200, { data: null, errors: [{ message: "Invalid dataset" }] });
    let err = await fetchError();
    expect([err.kind, err.message, err.isNotFound]).toEqual(["api", "Invalid dataset", false]);

    answer(503, {});
    err = await fetchError();
    expect([err.kind, err.message]).toEqual(["http", "gnomAD API returned an error (HTTP 503)."]);

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    err = await fetchError();
    expect(err.kind).toBe("network");
    expect(err.cause).toBeInstanceOf(TypeError);
  });

  it("needs a variant id", async () => {
    await expect(fetchGnomadVariant("")).rejects.toMatchObject({ kind: "api" });
  });
});

describe("fetchGnomadVariant parsing", () => {
  it("takes homozygotes from the top-level counts, not the per-population rows", async () => {
    // One real homozygote shows up three times in populations: sas, sas_XY, XY.
    const exome = sequencing({
      homozygote_count: 1,
      populations: [
        { id: "sas", ac: 5, an: 500, homozygote_count: 1, hemizygote_count: 0 },
        { id: "sas_XY", ac: 5, an: 300, homozygote_count: 1, hemizygote_count: 0 },
        { id: "XY", ac: 5, an: 300, homozygote_count: 1, hemizygote_count: 0 },
      ],
    });
    answer(200, variantBody("1-55051215-G-A", exome, null));
    const result = await fetchGnomadVariant("1-55051215-G-A");
    expect(result.exomeHom).toBe(1);
    expect(result.genomeHom).toBeNull();
    expect(result.totalHom).toBe(1);
    expect(result.ancestryRows).toEqual([{ group: "South Asian", ac: 5, an: 500, hom: 1, af: "0.010000" }]);
    expect(result.xyTotals).toEqual({ ac: 5, an: 300, homozygote_count: 1, hemizygote_count: 0, af: "0.016667" });
  });

  it("keeps a missing FAF null instead of zero", async () => {
    answer(200, variantBody("14-23415228-T-C", sequencing({ ac: 2, faf95: { popmax: null } }), sequencing({ ac: 1, faf95: null })));
    const result = await fetchGnomadVariant("14-23415228-T-C");
    expect(result.hasFaf).toBe(false);
    expect(result.grpmaxFaf).toBeNull();
    expect(result.exomeGrpmaxFaf).toBeNull();
    expect(result.genomeGrpmaxFaf).toBeNull();
  });

  it("takes the higher of the exome and genome FAFs", async () => {
    answer(200, variantBody("17-1-A-G", sequencing({ faf95: { popmax: 0.0001 } }), sequencing({ faf95: { popmax: 0.00034 } })));
    const result = await fetchGnomadVariant("17-1-A-G");
    expect(result.hasFaf).toBe(true);
    expect(result.grpmaxFaf).toBe("0.00034000");
    expect(result.exomeGrpmaxFaf).toBe("1.000e-4");
  });

  it("collects region flags from every level, adds non_par, and pre-ticks only FAF quality flags", async () => {
    const exome = sequencing({ filters: ["AC0"], hemizygote_count: 4, flags: [] });
    const genome = sequencing({ flags: ["lcr", "lof_flag"], hemizygote_count: 2 });
    answer(200, variantBody("X-154531452-G-A", exome, genome, ["segdup"]));
    const result = await fetchGnomadVariant("X-154531452-G-A");
    expect(result.regionFlags).toEqual(["segdup", "lcr", "lof_flag", "non_par"]);
    expect(result.autoQcFlags).toEqual(["segdup", "lcr", "non_par", "ac0"]);
    expect([result.exomeAc0, result.genomeAc0, result.hasAnyAc0]).toEqual([true, false, true]);
    expect(result.exomeFilters).toBe("AC0");
    expect(result.genomeFilters).toBe("Pass");
    expect([result.isXChromosome, result.chrom, result.totalHemi]).toEqual([true, "X", 6]);
  });

  it("says when one of exome or genome has no data", async () => {
    answer(200, variantBody("17-1-A-G", null, sequencing()));
    const result = await fetchGnomadVariant("17-1-A-G");
    expect(result.exomeFilters).toBe("No variant");
    expect([result.exomeAc, result.exomeAf]).toEqual([null, null]);
    expect([result.totalAc, result.totalAn, result.totalAf]).toEqual([10, 1000, "0.010000"]);
  });
});
