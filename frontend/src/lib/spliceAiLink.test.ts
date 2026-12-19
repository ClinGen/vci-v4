import { describe, expect, it } from "vitest";
import { spliceAiLookupLink } from "./spliceAiLink";

const variantParam = (link: string | null) => (link ? decodeURIComponent(/#variant=([^&]*)/.exec(link)![1]) : null);

describe("spliceAiLookupLink", () => {
  it("matches SpliceAI Lookup's own link for a ClinVar-style title", () => {
    expect(spliceAiLookupLink("NM_001089.3(ABCA3):c.875A>T (p.Glu292Val)", null, null, null)).toBe(
      "https://spliceailookup.broadinstitute.org/#variant=NM_001089.3(ABCA3)%3Ac.875A%3ET%20(p.Glu292Val)&hg=38&bc=basic&distance=500&mask=0&ra=0",
    );
  });

  it("prefers ClinVar's preferred name", () => {
    expect(variantParam(spliceAiLookupLink("NC_000017.11:g.7676154G>C", "TP53", "p.Pro72Arg", "NM_000546.6(TP53):c.215C>G (p.Pro72Arg)"))).toBe(
      "NM_000546.6(TP53):c.215C>G (p.Pro72Arg)",
    );
  });

  it("builds the same string from every title shape, without doubling the gene", () => {
    const expected = "NM_000546.6(TP53):c.215C>G (p.Pro72Arg)";
    expect(variantParam(spliceAiLookupLink("NM_000546.6(TP53):c.215C>G (p.Pro72Arg)", "TP53", "p.Pro72Arg", null))).toBe(expected);
    expect(variantParam(spliceAiLookupLink("NM_000546.6:c.215C>G (TP53)", null, "p.Pro72Arg", null))).toBe(expected);
    expect(variantParam(spliceAiLookupLink("NM_000546.6:c.215C>G", "TP53", "p.Pro72Arg", null))).toBe(expected);
  });

  it("passes a genomic HGVS through untouched", () => {
    expect(variantParam(spliceAiLookupLink("NC_000017.11:g.7676154G>C", "TP53", "p.Pro72Arg", null))).toBe("NC_000017.11:g.7676154G>C");
  });

  it("returns null without a change to look up", () => {
    expect(spliceAiLookupLink("CA000072", "TP53", null, null)).toBeNull();
    expect(spliceAiLookupLink(null, null, null, null)).toBeNull();
  });
});
