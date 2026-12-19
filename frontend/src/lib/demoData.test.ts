import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchClinVarByCodon, fetchClinVarSummary } from "./clinvarClient";
import {
  DEMO_ALLELE_REGISTRY_RECORD,
  DEMO_CLINVAR_CODON_ESEARCH,
  DEMO_CLINVAR_CODON_ESUMMARY,
  DEMO_CLINVAR_CODON_VARIANTS,
  DEMO_CLINVAR_DOCSUM,
  DEMO_CLINVAR_SUBMISSIONS,
  DEMO_CLINVAR_SUMMARY,
  DEMO_GNOMAD_RESPONSE,
  DEMO_GNOMAD_VARIANT,
  DEMO_LDH_PREDICTORS,
  DEMO_LDH_RESPONSE,
  DEMO_RESOLVED_VARIANT,
  DEMO_TRANSCRIPT_TABLES,
  DEMO_VEP_RESPONSE,
} from "./demoData";
import { fetchTranscriptTables, maneSelectRow, suggestVariantType } from "./ensemblClient";
import { fetchGnomadVariant, genomicHgvsToGnomadId } from "./gnomadClient";
import { fetchInSilicoPredictors } from "./ldhClient";
import { resolveVariantByCaid } from "./variantResolver";

function answer(body: unknown) {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 200 })));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("demo fixtures", () => {
  it("the resolved variant is what the resolver returns for the demo Registry record", async () => {
    answer(DEMO_ALLELE_REGISTRY_RECORD);
    expect(await resolveVariantByCaid(DEMO_RESOLVED_VARIANT.caid)).toEqual(DEMO_RESOLVED_VARIANT);
  });

  it("the gnomAD result is what the client returns for the demo response, for the demo variant", async () => {
    const variantId = genomicHgvsToGnomadId(DEMO_RESOLVED_VARIANT.genomicHgvsByBuild.GRCh38);
    expect(variantId).toBe(DEMO_GNOMAD_VARIANT.variantId);
    answer(DEMO_GNOMAD_RESPONSE);
    expect(await fetchGnomadVariant(variantId!)).toEqual(DEMO_GNOMAD_VARIANT);
  });

  it("the ClinVar summary is what the client returns for the demo document, for the demo variant", async () => {
    expect(DEMO_RESOLVED_VARIANT.clinvarId).toBe(DEMO_CLINVAR_SUMMARY.variationId);
    answer({ result: { uids: ["12351"], "12351": DEMO_CLINVAR_DOCSUM } });
    expect(await fetchClinVarSummary("12351")).toEqual(DEMO_CLINVAR_SUMMARY);
  });

  it("the codon variants are what the client returns for the demo ClinVar answers, for the demo variant", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(DEMO_CLINVAR_CODON_ESEARCH), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(DEMO_CLINVAR_CODON_ESUMMARY), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { geneSymbol, proteinChange, clinvarId } = DEMO_RESOLVED_VARIANT;
    expect(await fetchClinVarByCodon(geneSymbol!, proteinChange!, clinvarId!)).toEqual(DEMO_CLINVAR_CODON_VARIANTS);
    // The esummary asked for exactly the hits the fixture answers for.
    const summaryUrl = decodeURIComponent(String(fetchMock.mock.calls[1][0]));
    expect(summaryUrl).toContain(`id=${DEMO_CLINVAR_CODON_ESUMMARY.result.uids.join(",")}&`);
  });

  it("the transcript tables are what the client returns for the demo VEP response, for the demo variant", async () => {
    answer(DEMO_VEP_RESPONSE);
    const { GRCh38 } = DEMO_RESOLVED_VARIANT.genomicHgvsByBuild;
    expect(await fetchTranscriptTables(GRCh38, DEMO_RESOLVED_VARIANT.geneSymbol)).toEqual(DEMO_TRANSCRIPT_TABLES);
  });

  it("the demo variant's MANE Select title matches its Allele Registry title, and suggests missense", () => {
    expect(maneSelectRow(DEMO_TRANSCRIPT_TABLES)?.communityStandardTitle).toBe(DEMO_RESOLVED_VARIANT.communityStandardTitle);
    expect(suggestVariantType(DEMO_TRANSCRIPT_TABLES)).toEqual({ type: "missense", terms: ["missense_variant"], transcriptId: "NM_000546.6" });
  });

  it("the predictors are what the client returns for the demo LDH record, for the demo variant", async () => {
    answer(DEMO_LDH_RESPONSE);
    expect(await fetchInSilicoPredictors(DEMO_RESOLVED_VARIANT.caid)).toEqual(DEMO_LDH_PREDICTORS);
    expect(DEMO_LDH_PREDICTORS.clinvar?.variationId).toBe(DEMO_RESOLVED_VARIANT.clinvarId);
  });

  it("the germline submissions are among the demo variant's ClinVar submissions, newest first like the client's", () => {
    const scvs = DEMO_CLINVAR_DOCSUM.supporting_submissions?.scv ?? [];
    for (const submission of DEMO_CLINVAR_SUBMISSIONS) {
      expect(scvs).toContain(submission.accession?.replace(/\.\d+$/, ""));
    }
    const dates = DEMO_CLINVAR_SUBMISSIONS.map((s) => s.lastEvaluated ?? "");
    expect(dates).toEqual([...dates].sort().reverse());
  });
});
