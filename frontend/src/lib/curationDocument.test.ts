import { describe, expect, it } from "vitest";
import {
  CURATION_SCHEMA_VERSION,
  canonicalJson,
  emptyCaseControl,
  emptyClinicalSlice,
  emptyClnCcsExtra,
  emptyCuration,
  emptyFunctionalInput,
  emptyInformativeInput,
  emptyPeDraft,
  emptyPopulationSlice,
  emptyPredictedEffectInput,
  emptyProbandDraft,
  emptySummaryInput,
  functionalDirtyKey,
  informativeDirtyKey,
  peDraftSections,
  predictedEffectDirtyKey,
  gnomadFetchRecord,
  mergeQcFlags,
  migrateCuration,
  populationDirtyKey,
  qcFlagEditKey,
  resolvedSourceLabel,
} from "./curationDocument";

describe("canonicalJson", () => {
  it("ignores key order at every depth", () => {
    expect(canonicalJson({ b: 1, a: { d: [1, { y: 2, x: 1 }], c: null } })).toBe(
      canonicalJson({ a: { c: null, d: [1, { x: 1, y: 2 }] }, b: 1 }),
    );
  });

  it("keeps array order", () => {
    expect(canonicalJson([1, 2])).not.toBe(canonicalJson([2, 1]));
  });

  it("passes primitives through", () => {
    expect(canonicalJson("x")).toBe('"x"');
    expect(canonicalJson(null)).toBe("null");
  });
});

describe("mergeQcFlags", () => {
  const autoDetectable = ["segdup", "lcr"];

  it("takes auto-detectable flags from the fresh fetch", () => {
    expect(mergeQcFlags({ current: ["segdup"], fresh: ["lcr"], autoDetectable, isEdited: () => false })).toEqual(["lcr"]);
  });

  it("keeps flags gnomAD can't detect", () => {
    expect(mergeQcFlags({ current: ["hail_only"], fresh: ["lcr"], autoDetectable, isEdited: () => false })).toEqual([
      "hail_only",
      "lcr",
    ]);
  });

  it("keeps a curator's tick and a curator's untick", () => {
    const edited = new Set([qcFlagEditKey("segdup"), qcFlagEditKey("lcr")]);
    // segdup ticked by the curator, lcr unticked by the curator; gnomAD reports only lcr.
    expect(
      mergeQcFlags({ current: ["segdup"], fresh: ["lcr"], autoDetectable, isEdited: (key) => edited.has(key) }),
    ).toEqual(["segdup"]);
  });

  it("handles missing lists", () => {
    expect(mergeQcFlags({ current: null, fresh: undefined, autoDetectable, isEdited: () => false })).toEqual([]);
  });
});

describe("gnomadFetchRecord", () => {
  it("keeps the scoring inputs and provenance", () => {
    expect(
      gnomadFetchRecord(
        { datasetId: "gnomad_r4", datasetLabel: "gnomAD v4.1.1", variantId: "17-7676154-G-C", totalAc: 5, totalAn: 100, grpmaxFaf: "0.01", hasFaf: true, totalHom: 1, totalHemi: 0, regionFlags: ["segdup"], hasAnyAc0: false },
        1700000000000,
      ),
    ).toEqual({
      provider: "gnomad",
      datasetId: "gnomad_r4",
      datasetLabel: "gnomAD v4.1.1",
      variantId: "17-7676154-G-C",
      fetchedAt: 1700000000000,
      totalAc: 5,
      totalAn: 100,
      grpmaxFaf: "0.01",
      hasFaf: true,
      totalHom: 1,
      totalHemi: 0,
      regionFlags: ["segdup"],
      hasAnyAc0: false,
    });
  });

  it("is null without data and fills gaps with null", () => {
    expect(gnomadFetchRecord(null)).toBeNull();
    expect(gnomadFetchRecord({})).toMatchObject({ datasetId: null, fetchedAt: null, regionFlags: [] });
  });
});

describe("resolvedSourceLabel", () => {
  it("uses the free text for Other, otherwise the dataset label", () => {
    expect(resolvedSourceLabel("other", "In-house cohort", "gnomAD v4.1.1")).toBe("In-house cohort");
    expect(resolvedSourceLabel("gnomad", "", "gnomAD v4.1.1")).toBe("gnomAD v4.1.1");
    expect(resolvedSourceLabel("gnomad", "", null)).toBe("gnomAD v4.1.1");
  });
});

describe("populationDirtyKey", () => {
  it("ignores fetched data and edit bookkeeping", () => {
    const slice = emptyPopulationSlice();
    const refetched = { ...slice, gnomadFetch: gnomadFetchRecord({ totalAc: 3 }), curatorEdited: ["popFrq.vbcFaf"] };
    expect(populationDirtyKey(refetched)).toBe(populationDirtyKey(slice));
  });

  it("changes when a curator input changes", () => {
    const slice = emptyPopulationSlice();
    const edited = { ...slice, popHmz: { ...slice.popHmz, comment: "checked" } };
    expect(populationDirtyKey(edited)).not.toBe(populationDirtyKey(slice));
  });
});

describe("emptyCuration and migrateCuration", () => {
  it("starts unsaved at the current schema version", () => {
    const doc = emptyCuration();
    expect(doc).toMatchObject({ schemaVersion: CURATION_SCHEMA_VERSION, id: null, specification: { svcVersion: "4.0" } });
    expect(doc.population).toEqual(emptyPopulationSlice());
    expect(doc.clinical).toEqual(emptyClinicalSlice());
    expect(doc.predictedEffect).toEqual(emptyPredictedEffectInput());
    expect(doc.functional).toEqual(emptyFunctionalInput());
    expect(doc.informative).toEqual(emptyInformativeInput());
    expect(doc.literature).toEqual({ literatureOnlyEntries: [] });
    expect(doc.summary).toEqual({ statement: "", statementSaved: false });
    expect(emptySummaryInput()).not.toBe(emptySummaryInput());
  });

  it("starts a proband draft and case-control study blank", () => {
    const draft = emptyProbandDraft();
    expect(draft).toMatchObject({ id: "", source: "", curatedAtMs: null, multipleProbandsEnabled: false, hpoTags: [], locSeg: { observations: [] } });
    expect(draft).not.toHaveProperty("scoringMode");
    expect(draft).not.toHaveProperty("clnTableAtSave");
    expect(emptyCaseControl()).toMatchObject({ saved: false, curatedAtMs: null, extra: emptyClnCcsExtra() });
    expect(emptyClnCcsExtra()).toEqual({ scoringMode: "auto", manualValue: "", manualRationale: "", dnvRegion: "", dnvRate: "" });
    // Fresh objects each time, so one record's edits can't leak into another's.
    expect(emptyProbandDraft().clnAff).not.toBe(draft.clnAff);
  });

  it("returns a current document unchanged", () => {
    const doc = { ...emptyCuration(), id: "c1" };
    expect(migrateCuration(doc)).toBe(doc);
  });

  it("fills an older document from the empty one", () => {
    const migrated = migrateCuration({ schemaVersion: 0, id: "c2" });
    expect(migrated).toMatchObject({ schemaVersion: CURATION_SCHEMA_VERSION, id: "c2" });
    expect(migrated.population).toEqual(emptyPopulationSlice());
  });

  it("replaces anything that isn't a document", () => {
    expect(migrateCuration(null)).toEqual(emptyCuration());
    expect(migrateCuration("nope")).toEqual(emptyCuration());
  });
});

describe("Predicted Effect family", () => {
  it("starts with no variant type, REVEL and SpliceAI as the default predictors, and every code scored", () => {
    const draft = emptyPeDraft();
    expect(draft).toMatchObject({
      variantType: "",
      variantTypeAutoFilled: false,
      misAaPredictor: "REVEL",
      misSplPredictor: "SpliceAI",
      splPredictor: "",
      functionalEvidence: [],
      informativeVariants: [],
      fxnStatus: "score",
      fxnAaStatus: "score",
      fxnSplStatus: "score",
      infStatus: "score",
      infAaStatus: "score",
      infSplStatus: "score",
    });
    // The exon question is record-level now.
    for (const field of ["nulExonRelevance", "splExonRelevance", "misAaExonRelevance", "misSplExonRelevance"]) {
      expect(draft).not.toHaveProperty(field);
    }
    expect(emptyPeDraft().functionalEvidence).not.toBe(draft.functionalEvidence);
  });

  it("splits the draft into the document's three sections", () => {
    const draft = { ...emptyPeDraft(), variantType: "nonsense" as const, fxnComment: "f", infComment: "i" };
    const sections = peDraftSections(draft);
    expect(sections.predictedEffect).toEqual({ ...emptyPredictedEffectInput(), variantType: "nonsense" });
    expect(sections.functional).toEqual({ ...emptyFunctionalInput(), fxnComment: "f" });
    expect(sections.informative).toEqual({ ...emptyInformativeInput(), infComment: "i" });
    expect({ ...sections.predictedEffect, ...sections.functional, ...sections.informative }).toEqual(draft);
  });

  it("keeps each tab's dirty key to its own fields", () => {
    const draft = emptyPeDraft();
    const withFxnComment = { ...draft, fxnComment: "assay" };
    expect(predictedEffectDirtyKey(withFxnComment, null)).toBe(predictedEffectDirtyKey(draft, null));
    expect(informativeDirtyKey(withFxnComment)).toBe(informativeDirtyKey(draft));
    expect(functionalDirtyKey(withFxnComment)).not.toBe(functionalDirtyKey(draft));

    const withPrdComment = { ...draft, prdComment: "NMD" };
    expect(predictedEffectDirtyKey(withPrdComment, null)).not.toBe(predictedEffectDirtyKey(draft, null));
    expect(functionalDirtyKey(withPrdComment)).toBe(functionalDirtyKey(draft));

    const withVariant = { ...draft, informativeVariants: [{ id: "v1", variantId: "CA1", classification: "Pathogenic", pathway: "" as const, aaCategory: "" as const }] };
    expect(informativeDirtyKey(withVariant)).not.toBe(informativeDirtyKey(draft));
  });

  it("leaves confirming the suggested type out of Predicted Effect's key, and counts the exon answer only when passed", () => {
    const draft = { ...emptyPeDraft(), variantType: "missense" as const, variantTypeAutoFilled: true };
    expect(predictedEffectDirtyKey({ ...draft, variantTypeAutoFilled: false }, null)).toBe(predictedEffectDirtyKey(draft, null));
    expect(predictedEffectDirtyKey(draft, "all")).not.toBe(predictedEffectDirtyKey(draft, null));
    expect(predictedEffectDirtyKey(draft, "all")).not.toBe(predictedEffectDirtyKey(draft, "most"));
  });
});
