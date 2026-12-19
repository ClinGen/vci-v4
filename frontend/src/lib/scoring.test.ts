// Expected values come from sources independent of this code, so the tests can catch a wrong table:
//   [guidance] the SVCv4 summaries written for the curation UI (Supplements 4 and 5)
//   [Pejaver]  Pejaver et al. 2022, ClinGen-calibrated predictor thresholds
//   [provisional] SVCv4 hasn't finalized the value; this pins the current behavior
//   [prototype] matches the prototype's scoring; confirm the numbers against the cited supplement table
import { describe, expect, it } from "vitest";
import type { Proband } from "./scoring";
import {
  CLN_AFF_PLP_EXPLAINS_VALUE,
  CLN_AFF_PRACTICAL_CAP,
  POP_FRQ_NO_FAF_VALUE,
  alleleNumberShareOfTypical,
  caseReasoningFor,
  caseScoreFor,
  classificationFor,
  clnAffAggregate,
  clnAffIsCapped,
  clnAffPlpExplainsLabel,
  clnAffScore,
  clnAffTotalForProband,
  clnAltApplicable,
  clnAltScore,
  clnCcsAutoScore,
  clnCcsDnvScore,
  clnCcsEligible,
  clnCcsIsPositive,
  clnCcsNeedsStatistician,
  clnCcsScore,
  clnDnvApplicable,
  clnDnvNeedsRate,
  clnDnvScore,
  clnTableFor,
  clnTranscriptFactor,
  clnUafMoiBucket,
  clnUafNeedsAgeCheck,
  clnUafScore,
  functionalEvidencePoints,
  isLowAlleleNumber,
  locCombinedScore,
  locPheAfterSegregation,
  locPheScore,
  misAminoAcidTotal,
  misPredictorScore,
  nulCaps,
  popFrqClassifiesAlone,
  popFrqNeedsOtherSourceCheck,
  popFrqSuppressesCaseEvidence,
  popHmzHasTable7Row,
  popHmzScoreFromCount,
  popHmzTotalOccurrences,
  popSubtotalScore,
  probandCount,
} from "./scoring";

const AD = "Autosomal dominant inheritance (HP:0000006)";
const AR = "Autosomal recessive inheritance (HP:0000007)";
const XLR = "X-linked recessive inheritance (HP:0001419)";
const SD = "Semidominant inheritance (HP:0032113)";
const MITO = "Mitochondrial inheritance (HP:0001427)";
const UNDETERMINED = "Undetermined mode of inheritance (HP:0000005)";
const ALL = { exonPresence: "all" };

const proband = (overrides: Partial<Proband> = {}): Proband => ({ clnAff: {}, clnDnv: {}, ...overrides });

const CLEAN_CLN_AFF = {
  testingRelevance: "All relevant genes for MDE were tested",
  nonGeneticEtiology: "Unlikely",
  variantsOfInterest: "No additional variants of interest identified",
};

describe("POP_FRQ (Supplement 3)", () => {
  it("scores 0.0 when there is no filtering allele frequency [Supplement 3 p.1]", () => {
    expect(POP_FRQ_NO_FAF_VALUE).toBe(0.0);
  });

  it("withdraws CLN_AFF and CLN_DNV at -3.0 and below [Supplement 3 Fig 1]", () => {
    expect(popFrqSuppressesCaseEvidence(-1.0)).toBe(false);
    expect(popFrqSuppressesCaseEvidence(-3.0)).toBe(true);
    expect(popFrqSuppressesCaseEvidence(-6.0)).toBe(true);
    expect(popFrqSuppressesCaseEvidence(null)).toBe(false);
  });

  it("classifies on frequency alone at -6.0 only once the curator answers No [Supplement 3 Fig 1]", () => {
    expect(popFrqNeedsOtherSourceCheck(-6.0)).toBe(true);
    expect(popFrqNeedsOtherSourceCheck(-3.0)).toBe(false);
    expect(popFrqClassifiesAlone(-6.0, "no")).toBe(true);
    expect(popFrqClassifiesAlone(-6.0, "yes")).toBe(false);
    expect(popFrqClassifiesAlone(-6.0, undefined)).toBe(false);
    expect(popFrqClassifiesAlone(-3.0, "no")).toBe(false);
  });

  it("flags an allele number under a tenth of gnomAD v4's typical 1,180,000 [prototype]", () => {
    expect(isLowAlleleNumber(7040)).toBe(true); // Supplement 3's MSH2 example
    expect(isLowAlleleNumber(118000)).toBe(false);
    expect(isLowAlleleNumber(0)).toBe(false);
    expect(alleleNumberShareOfTypical(590000)).toBe(0.5);
  });
});

describe("POP_HMZ (Supplement 3 Table 7)", () => {
  it("scores each occurrence after the first by Mode of Inheritance, capped at -4", () => {
    expect(popHmzScoreFromCount(3, AD)).toBe(-2.0);
    expect(popHmzScoreFromCount(3, AR)).toBe(-1.0);
    expect(popHmzScoreFromCount(100, AD)).toBe(-4);
    expect(popHmzScoreFromCount(0, AD)).toBe(0);
  });

  it("is not evaluated for an MOI with no Table 7 row", () => {
    expect(popHmzHasTable7Row(MITO)).toBe(false);
    expect(popHmzScoreFromCount(3, MITO)).toBeNull();
    expect(popHmzScoreFromCount(0, "Other")).toBeNull();
  });

  it("counts hemizygotes for X-linked only", () => {
    expect(popHmzTotalOccurrences("2", "5", XLR)).toBe(7);
    expect(popHmzTotalOccurrences("2", "5", AD)).toBe(2);
    expect(popHmzTotalOccurrences("", "", AD)).toBeNull();
  });
});

describe("CLN_CCS case-control [guidance]", () => {
  it("is eligible with at least 5 cases in at least 100 individuals", () => {
    expect(clnCcsEligible(5, 100)).toBe(true);
    expect(clnCcsEligible("5", "100")).toBe(true);
    expect(clnCcsEligible(4, 100)).toBe(false);
    expect(clnCcsEligible(5, 99)).toBe(false);
  });

  it("scores +4.0 only when the odds ratio exceeds 5.0 and the 95% CI excludes 1.0", () => {
    expect(clnCcsScore("5.1", "yes")).toBe(4.0);
    expect(clnCcsScore("12", "no")).toBe(0.0);
  });

  it("is not evaluated until both inputs are given", () => {
    expect(clnCcsScore("", "yes")).toBeNull();
    expect(clnCcsScore("12", undefined)).toBeNull();
  });
});

describe("CLN_CCS outcomes (Supplement 4, Figure 1)", () => {
  it("gives no automatic value at OR <= 5.0: consult a statistician [Supplement 4 Fig 1]", () => {
    expect(clnCcsAutoScore("5.0", "yes")).toBeNull();
    expect(clnCcsAutoScore("0.8", "yes")).toBeNull();
    expect(clnCcsNeedsStatistician("5.0")).toBe(true);
    expect(clnCcsNeedsStatistician("5.01")).toBe(false);
    expect(clnCcsNeedsStatistician("")).toBe(false);
  });

  it("uses a manual score only with a rationale [prototype]", () => {
    expect(clnCcsScore("2", "yes", { scoringMode: "manual", manualValue: "1.5", manualRationale: "statistician: 1.5" })).toBe(1.5);
    expect(clnCcsScore("2", "yes", { scoringMode: "manual", manualValue: "1.5", manualRationale: "  " })).toBeNull();
    expect(clnCcsScore("2", "yes", { scoringMode: "manual", manualValue: "", manualRationale: "why" })).toBeNull();
    expect(clnCcsScore("12", "yes", { scoringMode: "auto" })).toBe(4.0);
  });

  it("NAs the other CLN codes only for a positive score [Supplement 4]", () => {
    expect(clnCcsIsPositive(4)).toBe(true);
    expect(clnCcsIsPositive(0)).toBe(false);
    expect(clnCcsIsPositive(-1)).toBe(false);
    expect(clnCcsIsPositive(null)).toBe(false);
  });
});

describe("CLN_DNV de novo within a case-control cohort [Supplement 4 Table 3]", () => {
  const dnv = (phenotypicSpecificity: string | undefined, parentalConfirmation: string, rate?: string, region = "coding") =>
    ({ phenotypicSpecificity, deNovoStatus: "Is de novo", parentalConfirmation, region, rate });

  it("scores confirmed de novo by phenotype specificity for dominant disorders", () => {
    expect(clnCcsDnvScore(AD, dnv("Specific for MDE", "Confirmed"), ALL)).toBe(7.0);
    expect(clnCcsDnvScore(AD, dnv("Consistent with MDE", "Confirmed"), ALL)).toBe(4.0);
  });

  it("scores unconfirmed de novo by the MDE's de novo rate", () => {
    expect(clnCcsDnvScore(AD, dnv("Specific for MDE", "Not confirmed", "50+"), ALL)).toBe(6.0);
    expect(clnCcsDnvScore(AD, dnv("Specific for MDE", "Not confirmed", "5-9"), ALL)).toBe(3.0);
    expect(clnCcsDnvScore(AD, dnv("Consistent with MDE", "Not confirmed", "10-49"), ALL)).toBe(2.0);
    expect(clnCcsDnvScore(AD, dnv("Consistent with MDE", "Not confirmed", "5-9"), ALL)).toBe(0.0);
    expect(clnCcsDnvScore(AD, dnv("Specific for MDE", "Not confirmed"), ALL)).toBeNull();
  });

  it("halves for exon presence in most transcripts and is not evaluated until it's answered", () => {
    expect(clnCcsDnvScore(AD, dnv("Specific for MDE", "Confirmed"), { exonPresence: "most" })).toBe(3.5);
    expect(clnCcsDnvScore(AD, dnv("Specific for MDE", "Confirmed"))).toBeNull();
  });

  it("scores 0 when the phenotype is inconsistent or the variant isn't de novo", () => {
    expect(clnCcsDnvScore(AD, dnv("Not consistent", "Confirmed"), ALL)).toBe(0.0);
    expect(clnCcsDnvScore(AD, { ...dnv("Specific for MDE", "Confirmed"), deNovoStatus: "Not de novo" }, ALL)).toBe(0.0);
  });

  it("is not evaluated for MOIs that need per-proband data, or before both answers are given", () => {
    expect(clnCcsDnvScore(XLR, dnv("Specific for MDE", "Confirmed"), ALL)).toBeNull();
    expect(clnCcsDnvScore(AD, dnv(undefined, "Confirmed"), ALL)).toBeNull();
  });
});

describe("Supplement 4 table choice by MOI [guidance]", () => {
  it("uses the monoallelic table for dominant disorders", () => {
    expect(clnTableFor(AD, proband())).toBe("monoallelic");
  });

  it("uses the biallelic table for recessive disorders", () => {
    expect(clnTableFor(AR, proband())).toBe("biallelic");
  });

  it("depends on sex for X-linked recessive disorders", () => {
    expect(clnTableFor(XLR, proband({ sex: "Female" }))).toBe("biallelic");
    expect(clnTableFor(XLR, proband({ sex: "Male" }))).toBe("monoallelic");
  });

  it("has no table for MOIs Supplement 4 doesn't address", () => {
    expect(clnTableFor("Other", proband())).toBeNull();
    expect(clnTableFor(UNDETERMINED, proband())).toBeNull();
  });

  it("counts mitochondrial probands with the monoallelic table [Supplement 4, revised]", () => {
    expect(clnTableFor(MITO, proband())).toBe("monoallelic");
  });
});

describe("CLN_AFF affected proband, monoallelic [guidance]", () => {
  it("scores higher for a phenotype specific to the MDE", () => {
    const specific = proband({ clnAff: { ...CLEAN_CLN_AFF, phenotypicSpecificity: "Specific for MDE" } });
    const consistent = proband({ clnAff: { ...CLEAN_CLN_AFF, phenotypicSpecificity: "Consistent with MDE" } });
    expect(clnAffScore(AD, specific)).toBe(1.0);
    expect(clnAffScore(AD, consistent)).toBe(0.5);
  });

  it("scores lower when testing was incomplete", () => {
    const partial = proband({
      clnAff: {
        ...CLEAN_CLN_AFF,
        testingRelevance: "Not all relevant genes for disorder tested OR High number of unexplained cases",
        phenotypicSpecificity: "Specific for MDE",
      },
    });
    expect(clnAffScore(AD, partial)).toBe(0.5);
  });

  it("scores 0 when the phenotype is not consistent or another P/LP variant explains it", () => {
    expect(clnAffScore(AD, proband({ clnAff: { ...CLEAN_CLN_AFF, phenotypicSpecificity: "Not consistent" } }))).toBe(0.0);
    const explained = proband({
      clnAff: {
        ...CLEAN_CLN_AFF,
        phenotypicSpecificity: "Specific for MDE",
        variantsOfInterest: "Additional P/LP variant identified that explains phenotype",
      },
    });
    expect(clnAffScore(AD, explained)).toBe(0.0);
  });

  it("is not evaluated until the required questions are answered", () => {
    expect(clnAffScore(AD, proband({ clnAff: { phenotypicSpecificity: "Specific for MDE" } }))).toBeNull();
  });

  it("is not evaluated for an MOI with no Supplement 4 table [prototype]", () => {
    expect(clnAffScore("Other", proband({ clnAff: { ...CLEAN_CLN_AFF, phenotypicSpecificity: "Specific for MDE" } }))).toBeNull();
  });
});

describe("CLN_AFF record totals", () => {
  const specific = (extra: Partial<Proband> = {}) => proband({ scoringMode: "affected", clnAff: { ...CLEAN_CLN_AFF, phenotypicSpecificity: "Specific for MDE" }, ...extra });

  it("applies exon presence: full points for All, half for Most, not evaluated for Few or unanswered [Supplement 4 Tables 1-3]", () => {
    expect(clnTranscriptFactor("all")).toBe(1);
    expect(clnTranscriptFactor("most")).toBe(0.5);
    expect(clnTranscriptFactor("few")).toBeNull();
    expect(clnTranscriptFactor(undefined)).toBeNull();
    expect(clnAffTotalForProband(AD, specific(), ALL)).toBe(1.0);
    expect(clnAffTotalForProband(AD, specific(), { exonPresence: "most" })).toBe(0.5);
    expect(clnAffTotalForProband(AD, specific(), { exonPresence: "few" })).toBeNull();
    expect(clnAffTotalForProband(AD, specific())).toBeNull();
  });

  it("multiplies by the number of equivalent individuals, defaulting to 1 [prototype]", () => {
    expect(probandCount(specific({ multipleProbandsEnabled: true, numberOfProbands: "3" }))).toBe(3);
    expect(probandCount(specific({ multipleProbandsEnabled: true, numberOfProbands: "0" }))).toBe(1);
    expect(probandCount(specific({ multipleProbandsEnabled: false, numberOfProbands: "3" }))).toBe(1);
    expect(clnAffTotalForProband(AD, specific({ multipleProbandsEnabled: true, numberOfProbands: 4 }), ALL)).toBe(4.0);
  });

  it("caps the CLN_AFF total at +10.0 [Supplement 4]", () => {
    const many = Array.from({ length: 12 }, () => specific());
    expect(CLN_AFF_PRACTICAL_CAP).toBe(10.0);
    expect(clnAffAggregate(many, AD, ALL)).toBe(10.0);
    expect(clnAffIsCapped(many, AD, ALL)).toBe(true);
    expect(clnAffAggregate(many.slice(0, 3), AD, ALL)).toBe(3.0);
    expect(clnAffIsCapped(many.slice(0, 3), AD, ALL)).toBe(false);
  });

  it("labels the 0-point P/LP row by table [Supplement 4 Tables 1-2]", () => {
    expect(clnAffPlpExplainsLabel("monoallelic")).toMatch(/in trans in the same gene, or .* different gene/);
    expect(clnAffPlpExplainsLabel("biallelic")).toBe("Additional P/LP variant in a different gene that explains the phenotype");
    expect(CLN_AFF_PLP_EXPLAINS_VALUE).toBe("Additional P/LP variant identified that explains phenotype");
  });
});

describe("CLN_DNV per proband [Supplement 4 Table 3]", () => {
  const deNovo = (phenotypicSpecificity: string, clnDnv: Record<string, string>, extra: Partial<Proband> = {}) =>
    proband({ clnAff: { ...CLEAN_CLN_AFF, phenotypicSpecificity }, clnDnv: { deNovoStatus: "Is de novo", region: "coding", ...clnDnv }, ...extra });

  it("scores by phenotype, parentage, region and de novo rate", () => {
    expect(clnDnvScore(AD, deNovo("Specific for MDE", { parentalConfirmation: "Confirmed" }), ALL)).toBe(7.0);
    expect(clnDnvScore(AD, deNovo("Consistent with MDE", { parentalConfirmation: "Confirmed" }), ALL)).toBe(4.0);
    expect(clnDnvScore(AD, deNovo("Specific for MDE", { parentalConfirmation: "Not confirmed", deNovoRate: "10-49" }), ALL)).toBe(4.0);
    expect(clnDnvScore(AD, deNovo("Consistent with MDE", { parentalConfirmation: "Not confirmed", deNovoRate: "50+" }), ALL)).toBe(3.0);
    expect(clnDnvScore(AD, deNovo("Specific for MDE", { parentalConfirmation: "Not confirmed", deNovoRate: "<5" }), ALL)).toBe(0.0);
    expect(clnDnvScore(AD, deNovo("Specific for MDE", { parentalConfirmation: "Confirmed", region: "non-coding" }), ALL)).toBe(1.0);
    expect(clnDnvScore(AD, deNovo("Specific for MDE", { parentalConfirmation: "Not confirmed", region: "non-coding" }), ALL)).toBe(0.0);
  });

  it("gives nothing for unconfirmed parentage under recessive inheritance, or X-linked recessive unless male", () => {
    expect(clnDnvScore(AR, deNovo("Consistent with MDE", { parentalConfirmation: "Not confirmed", deNovoRate: "50+" }, { clnAff: { ...CLEAN_CLN_AFF, phenotypicSpecificity: "Consistent with MDE", secondVariantCategory: "homozygous" } }), ALL)).toBe(0.0);
    expect(clnDnvScore(XLR, deNovo("Specific for MDE", { parentalConfirmation: "Not confirmed", deNovoRate: "50+" }, { sex: "Male" }), ALL)).toBe(6.0);
    expect(clnDnvNeedsRate({ modeOfInheritance: XLR, sex: "Female", parentalConfirmation: "Not confirmed", region: "coding" })).toBe(false);
    expect(clnDnvNeedsRate({ modeOfInheritance: AD, parentalConfirmation: "Not confirmed", region: "coding" })).toBe(true);
  });

  it("isn't used for mitochondrial inheritance", () => {
    expect(clnDnvApplicable(MITO)).toBe(false);
    expect(clnDnvScore(MITO, deNovo("Specific for MDE", { parentalConfirmation: "Confirmed" }), ALL)).toBe(0.0);
  });

  it("only adds weight to probands with a positive CLN_AFF score", () => {
    const explained = deNovo("Specific for MDE", { parentalConfirmation: "Confirmed" }, { clnAff: { ...CLEAN_CLN_AFF, phenotypicSpecificity: "Specific for MDE", variantsOfInterest: CLN_AFF_PLP_EXPLAINS_VALUE } });
    expect(clnDnvScore(AD, explained, ALL)).toBe(0.0);
  });

  it("reads Not Evaluated until exon presence is answered [prototype]", () => {
    expect(clnDnvScore(AD, deNovo("Specific for MDE", { parentalConfirmation: "Confirmed" }))).toBeNull();
    expect(clnDnvScore(AD, deNovo("Specific for MDE", { parentalConfirmation: "Confirmed" }), { exonPresence: "most" })).toBe(3.5);
  });

  it("explains unconfirmed parentage without crashing when parentage is blank [prototype]", () => {
    const p = deNovo("Specific for MDE", {});
    expect(caseReasoningFor("CLN_DNV", p, AD, ALL)[0]).toContain("unspecified parental relationships");
  });
});

describe("CLN_UAF unaffected observations [Supplement 4 Table 5]", () => {
  const unaffected = (clnUaf: Record<string, string>) => proband({ clnUaf: { phenotypicPenetrance: "Age-matched penetrance of MDE is near 100%", ...clnUaf } });

  it("needs the individual to be within the penetrance estimate's age range", () => {
    expect(clnUafNeedsAgeCheck("Age-matched penetrance of MDE is near 100%")).toBe(true);
    expect(clnUafNeedsAgeCheck("Age-matched penetrance of MDE is <80%")).toBe(false);
    expect(clnUafScore(AD, unaffected({ withinPenetranceAgeRange: "yes" }))).toBe(-4.0);
    expect(clnUafScore(AD, unaffected({ withinPenetranceAgeRange: "no" }))).toBe(0.0);
    expect(clnUafScore(AD, unaffected({}))).toBeNull();
  });

  it("has no column for Other or Undetermined inheritance [prototype]", () => {
    expect(clnUafMoiBucket(SD)).toBe("dominant");
    expect(clnUafMoiBucket(XLR)).toBe("recessive");
    expect(clnUafMoiBucket(UNDETERMINED)).toBeNull();
    expect(clnUafScore("Other", unaffected({ withinPenetranceAgeRange: "yes" }))).toBeNull();
  });

  it("still uses the dominant column for mitochondrial inheritance, an unreviewed fallback [prototype]", () => {
    expect(clnUafMoiBucket(MITO)).toBe("dominant");
  });
});

describe("CLN_ALT applicability [Supplement 4]", () => {
  it("doesn't apply to autosomal recessive MDEs", () => {
    expect(clnAltApplicable(AR)).toBe(false);
    expect(clnAltApplicable(AD)).toBe(true);
    expect(clnAltApplicable(XLR)).toBe(true);
  });
});

describe("CLN_ALT alternate cause [guidance]", () => {
  it("ranges from 0.0 down to -1.0 by phenotype severity", () => {
    expect(clnAltScore(proband({ clnAlt: { severityCategory: "more-severe-or-multiallele" } }))).toBe(0.0);
    expect(clnAltScore(proband({ clnAlt: { severityCategory: "not-more-severe" } }))).toBe(-0.5);
  });

  it("only allows the -1.0 tier when the alternate-cause variant is in the same gene", () => {
    const severity = "not-consistent-recessive";
    expect(clnAltScore(proband({ clnAlt: { severityCategory: severity, secondVariantGeneRelationship: "same-gene" } }))).toBe(-1.0);
    expect(clnAltScore(proband({ clnAlt: { severityCategory: severity, secondVariantGeneRelationship: "different-gene" } }))).toBeNull();
  });
});

describe("LOC_PHE specific phenotype [guidance]", () => {
  it.each([
    ["<33%", 0.0],
    ["33–50%", 1.0],
    ["51–67%", 2.0],
    ["68–81%", 3.0],
    ["≥82%", 4.0],
  ])("diagnostic yield %s scores %d", (diagnosticYield, points) => {
    expect(locPheScore(proband({ locPhe: { vbcEligible: "yes", diagnosticYield } }))).toBe(points);
  });

  it("scores 0 when the VBC isn't eligible and is not evaluated without data", () => {
    expect(locPheScore(proband({ locPhe: { vbcEligible: "no" } }))).toBe(0.0);
    expect(locPheScore(proband({ locPhe: { vbcEligible: "no-data" } }))).toBeNull();
  });
});

describe("LOC combined phenotype and segregation [guidance]", () => {
  it("caps the combined score at +4.0", () => {
    expect(locCombinedScore(3.0, 2.0)).toBe(4.0);
  });

  it("lets a confirmed non-segregation (-4.0) override everything and zero out LOC_PHE", () => {
    expect(locCombinedScore(4.0, -4.0)).toBe(-4.0);
    expect(locPheAfterSegregation(3.0, -4.0)).toBe(0.0);
    expect(locPheAfterSegregation(3.0, 2.0)).toBe(3.0);
  });

  it("is not evaluated when neither part is", () => {
    expect(locCombinedScore(null, null)).toBeNull();
  });
});

describe("caseScoreFor routes each code to its scorer", () => {
  it("matches the code-specific scorers", () => {
    const p = proband({ clnAff: { ...CLEAN_CLN_AFF, phenotypicSpecificity: "Specific for MDE" }, locPhe: { vbcEligible: "no" } });
    expect(caseScoreFor("CLN_AFF", p, AD, ALL)).toBe(clnAffScore(AD, p));
    expect(caseScoreFor("CLN_AFF", p, AD)).toBeNull(); // exon presence not answered
    expect(caseScoreFor("LOC_PHE", p, AD)).toBe(0.0);
  });

  it("returns null for codes that aren't scored per case", () => {
    expect(caseScoreFor("POP_FRQ", proband(), AD)).toBeNull();
  });
});

describe("Missense amino-acid pathway exon presence [prototype]", () => {
  it("scales a positive predictor score by the shared exon-presence answer; Few takes the old 0% row", () => {
    const base = { misAaPredictor: "REVEL", misAaScore: "0.932" };
    expect(misAminoAcidTotal({ ...base, exonPresence: "all" }).modified).toBe(4.0);
    expect(misAminoAcidTotal({ ...base, exonPresence: "most" }).modified).toBe(2.0);
    expect(misAminoAcidTotal({ ...base, exonPresence: "few" }).modified).toBe(0.0);
    expect(misAminoAcidTotal(base).modified).toBeNull();
  });
});

describe("Nonsense caps (Supplement 8) [prototype]", () => {
  it("caps prediction + functional at +10 for NUL_ and +9 for CDS_, and the total at +10 for both", () => {
    expect(nulCaps("NUL_PRD")).toEqual({ combinedCap: [-8, 10], finalCap: [-8, 10] });
    expect(nulCaps("CDS_PRD")).toEqual({ combinedCap: [-8, 9], finalCap: [-8, 10] });
  });
});

describe("Population subtotal [prototype]", () => {
  it("adds POP_FRQ and POP_HMZ, floors the sum at -10, and is null when neither is scored", () => {
    expect(popSubtotalScore(null, null)).toBeNull();
    expect(popSubtotalScore(-4, null)).toBe(-4);
    expect(popSubtotalScore(null, -2)).toBe(-2);
    expect(popSubtotalScore(-8, -4)).toBe(-10);
  });
});

describe("REVEL missense predictor points [Pejaver]", () => {
  it.each([
    ["0.932", 4.0],
    ["0.931", 3.0],
    ["0.773", 2.0],
    ["0.772", 1.0],
    ["0.644", 1.0],
    ["0.643", 0.0],
    ["0.291", 0.0],
    ["0.290", -1.0],
    ["0.183", -2.0],
    ["0.016", -4.0],
  ])("score %s gives %d points", (score, points) => {
    expect(misPredictorScore("REVEL", score)).toBe(points);
  });

  it("returns null for an unknown predictor or a non-numeric score", () => {
    expect(misPredictorScore("NotAPredictor", "0.9")).toBeNull();
    expect(misPredictorScore("REVEL", "abc")).toBeNull();
  });
});

describe("Functional evidence (Supplement 20)", () => {
  it("scores 0 for an assay inconsistent with the molecular mechanism [guidance]", () => {
    expect(functionalEvidencePoints({ id: "a", mechanismConsistent: false, numBenignControls: 10, numPathogenicControls: 10, resultRange: "pathogenic" })).toBe(0);
  });

  it("is not evaluated until mechanism consistency is answered", () => {
    expect(functionalEvidencePoints({ id: "a", numBenignControls: 10, numPathogenicControls: 10, resultRange: "pathogenic" })).toBeNull();
    expect(functionalEvidencePoints(null)).toBeNull();
  });

  it("uses curator-entered points for model organism evidence", () => {
    expect(functionalEvidencePoints({ id: "a", kind: "model-organism", manualPoints: "2" })).toBe(2);
    expect(functionalEvidencePoints({ id: "a", kind: "model-organism", manualPoints: "" })).toBeNull();
  });
});

describe("Classification from total points [provisional]", () => {
  it.each([
    [-4, "Benign"],
    [-0.5, "Likely Benign"],
    [0, "Uncertain Significance"],
    [5.5, "Uncertain Significance"],
    [6, "Likely Pathogenic"],
    [9.5, "Likely Pathogenic"],
    [10, "Pathogenic"],
  ])("%d points is %s", (total, classification) => {
    expect(classificationFor(total)).toBe(classification);
  });
});
