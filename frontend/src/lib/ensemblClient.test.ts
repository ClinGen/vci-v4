import { afterEach, describe, expect, it, vi } from "vitest";
import {
  EnsemblFetchError,
  fetchTranscriptTables,
  maneSelectRow,
  suggestVariantType,
  toCommunityStandardTitle,
  type TranscriptRow,
  type TranscriptTableResult,
  type VepResult,
} from "./ensemblClient";

function answer(status: number, body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

// Trimmed from VEP's real answer for MYH7 c.5326A>G (prototype's worked
// example), plus an intronic row.
const MYH7: VepResult = {
  most_severe_consequence: "missense_variant",
  transcript_consequences: [
    {
      transcript_id: "NM_000257.4",
      gene_symbol: "MYH7",
      hgvsc: "NM_000257.4:c.5326A>G",
      hgvsp: "NP_000248.2:p.Ser1776Gly",
      exon: "37/40",
      consequence_terms: ["missense_variant"],
      mane_select: "ENST00000355349.4",
    },
    {
      transcript_id: "ENST00000355349",
      gene_symbol: "MYH7",
      hgvsc: "ENST00000355349.4:c.5326A>G",
      hgvsp: "ENSP00000347507.3:p.Ser1776Gly",
      exon: "37/40",
      consequence_terms: ["missense_variant", "splice_region_variant"],
      mane_select: "NM_000257.4",
    },
    { transcript_id: "ENST00000999999", gene_symbol: "MYH7", hgvsc: "ENST00000999999.1:c.100+5A>G", intron: "2/3", consequence_terms: ["intron_variant"] },
    { transcript_id: "ENST00000888888", gene_symbol: "MYH7", consequence_terms: ["upstream_gene_variant"] },
  ],
};

describe("toCommunityStandardTitle", () => {
  it("puts the gene inside the transcript half and the protein change in parentheses", () => {
    expect(toCommunityStandardTitle("NM_000257.4:c.5326A>G", "MYH7", "NP_000248.2:p.Ser1776Gly")).toBe(
      "NM_000257.4(MYH7):c.5326A>G (p.Ser1776Gly)",
    );
  });

  it("leaves out what it doesn't have", () => {
    expect(toCommunityStandardTitle("NM_000257.4:c.5326A>G", "MYH7", null)).toBe("NM_000257.4(MYH7):c.5326A>G");
    expect(toCommunityStandardTitle("NM_000257.4:c.5326A>G", "", "NP_000248.2:p.Ser1776Gly")).toBe("NM_000257.4:c.5326A>G (p.Ser1776Gly)");
    expect(toCommunityStandardTitle(undefined, "MYH7", null)).toBeNull();
  });
});

describe("fetchTranscriptTables", () => {
  it("asks VEP for exon and intron numbers", async () => {
    const fetchMock = answer(200, [MYH7]);
    await fetchTranscriptTables("NC_000014.9:g.23415228T>C");
    const requested = decodeURIComponent(String(fetchMock.mock.calls[0][0]));
    expect(requested).toContain("/vep/human/hgvs/NC_000014.9%3Ag.23415228T%3EC?");
    expect(requested).toContain("&numbers=1");
    expect(requested).toContain("merged=true");
  });

  it("splits rows by source, titles them and drops rows without a change", async () => {
    answer(200, [MYH7]);
    const result = await fetchTranscriptTables("NC_000014.9:g.23415228T>C");
    expect(result.geneSymbol).toBe("MYH7");
    expect(result.mostSevereConsequence).toBe("missense_variant");
    expect(result.refSeqTranscripts).toEqual<TranscriptRow[]>([
      {
        change: "NM_000257.4(MYH7):c.5326A>G",
        communityStandardTitle: "NM_000257.4(MYH7):c.5326A>G (p.Ser1776Gly)",
        transcriptId: "NM_000257.4",
        exon: "37/40",
        intron: "",
        protein: "NP_000248.2:p.Ser1776Gly",
        consequence: "missense_variant",
        mane: true,
        manePlusClinical: false,
      },
    ]);
    expect(result.ensemblTranscripts.map((r) => [r.transcriptId, r.exon, r.intron, r.mane])).toEqual([
      ["ENST00000355349", "37/40", "", true],
      ["ENST00000999999", "", "2/3", false],
    ]);
  });

  it("falls back to the canonical flag when no row is marked MANE Select", async () => {
    answer(200, [
      { transcript_consequences: [{ transcript_id: "NM_1.1", hgvsc: "NM_1.1:c.1A>G", canonical: 1 }, { transcript_id: "NM_2.1", hgvsc: "NM_2.1:c.1A>G" }] },
    ]);
    const result = await fetchTranscriptTables("NC_1:g.1A>G", "GENE");
    expect(result.refSeqTranscripts.map((r) => [r.change, r.mane])).toEqual([
      ["NM_1.1(GENE):c.1A>G", true],
      ["NM_2.1(GENE):c.1A>G", false],
    ]);
  });

  it("reports VEP errors and empty answers", async () => {
    await expect(fetchTranscriptTables("  ")).rejects.toThrow("No genomic HGVS");
    answer(400, { error: "Unable to parse HGVS notation" });
    await expect(fetchTranscriptTables("bad")).rejects.toThrow("Ensembl VEP returned an error (HTTP 400) (Unable to parse HGVS notation).");
    answer(200, []);
    await expect(fetchTranscriptTables("NC_1:g.1A>G")).rejects.toBeInstanceOf(EnsemblFetchError);
  });
});

function tablesWithMane(consequence: string, source: "refSeq" | "ensembl" = "refSeq"): TranscriptTableResult {
  const row: TranscriptRow = {
    change: "NM_1.1(GENE):c.1A>G",
    communityStandardTitle: "NM_1.1(GENE):c.1A>G",
    transcriptId: source === "refSeq" ? "NM_1.1" : "ENST1",
    exon: "1/2",
    intron: "",
    protein: "",
    consequence,
    mane: true,
    manePlusClinical: false,
  };
  return {
    refSeqTranscripts: source === "refSeq" ? [row] : [],
    ensemblTranscripts: source === "ensembl" ? [row] : [],
    geneSymbol: "GENE",
    mostSevereConsequence: null,
  };
}

describe("suggestVariantType", () => {
  it("maps the MANE Select consequence onto a variant type", () => {
    expect(suggestVariantType(tablesWithMane("missense_variant"))).toEqual({ type: "missense", terms: ["missense_variant"], transcriptId: "NM_1.1" });
    expect(suggestVariantType(tablesWithMane("stop_gained"))?.type).toBe("nonsense");
    expect(suggestVariantType(tablesWithMane("splice_donor_variant"))?.type).toBe("canonical-splice");
    expect(suggestVariantType(tablesWithMane("splice_acceptor_variant"))?.type).toBe("canonical-splice");
  });

  it("ignores extra terms that don't name another type", () => {
    expect(suggestVariantType(tablesWithMane("missense_variant, splice_region_variant"))?.type).toBe("missense");
  });

  it("suggests nothing when the terms name two types, or none it scores", () => {
    expect(suggestVariantType(tablesWithMane("stop_gained, splice_donor_variant"))).toEqual({
      type: null,
      reason: "ambiguous",
      terms: ["stop_gained", "splice_donor_variant"],
      transcriptId: "NM_1.1",
    });
    expect(suggestVariantType(tablesWithMane("splice_region_variant, intron_variant"))).toMatchObject({ type: null, reason: "unsupported" });
    expect(suggestVariantType(tablesWithMane(""))).toMatchObject({ type: null, reason: "unsupported", terms: [] });
  });

  it("reads the Ensembl MANE row when there's no RefSeq one, and returns null without either", () => {
    expect(suggestVariantType(tablesWithMane("stop_gained", "ensembl"))).toMatchObject({ type: "nonsense", transcriptId: "ENST1" });
    expect(suggestVariantType(null)).toBeNull();
    expect(suggestVariantType({ ...tablesWithMane("missense_variant"), refSeqTranscripts: [] })).toBeNull();
    expect(maneSelectRow(undefined)).toBeNull();
  });
});
