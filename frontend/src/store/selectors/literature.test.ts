import { describe, expect, it } from "vitest";
import { emptyCaseControl, emptyProbandDraft, type ProbandRecord } from "../../lib/curationDocument";
import { DEMO_RESOLVED_VARIANT } from "../../lib/demoData";
import type { CandidatePaper } from "../../lib/literatureCandidates";
import { recordOpened } from "../actions";
import { moveLiteratureEntryToClinicalLocus } from "../clinical";
import { makeStore } from "../index";
import { openRecord } from "../openRecord";
import { literatureCandidateReviewed, manualPmidsAdded } from "../slices/literature";
import {
  byYearDesc,
  caseControlFields,
  probandFields,
  selectAppliedLiteratureEntries,
  selectCandidateLists,
  selectKnownPmids,
  selectLiteratureSearchContext,
  selectNotYetAppliedLiteratureEntries,
} from "./literature";

type Store = ReturnType<typeof makeStore>;

function openDemo(): Store {
  const store = makeStore();
  store.dispatch(recordOpened(DEMO_RESOLVED_VARIANT));
  return store;
}

const labels = (rows: { label: string }[]) => rows.map((r) => r.label);
const valueOf = (rows: { label: string; value: unknown }[], label: string) => rows.find((r) => r.label === label)?.value;

function proband(overrides: Partial<ProbandRecord>): ProbandRecord {
  return { ...emptyProbandDraft(), ...overrides };
}

describe("probandFields", () => {
  it("lists the fields the proband's scoring category asked about, titled by its label", () => {
    const rows = probandFields(
      proband({
        label: "II-1",
        scoringMode: "affected",
        hpoTags: ["HP:1", "HP:2"],
        clnAff: { ...emptyProbandDraft().clnAff, secondVariantCategory: "homozygous" },
        clnDnv: { ...emptyProbandDraft().clnDnv, deNovoStatus: "Is de novo", parentalConfirmation: "Confirmed" },
      }),
    );
    expect(rows[0]).toEqual({ label: "Proband Label", value: "II-1" });
    expect(valueOf(rows, "Phenotype HPO terms")).toBe("HP:1, HP:2");
    expect(valueOf(rows, "Second variant (biallelic)")).toBe("Homozygous VBC");
    expect(valueOf(rows, "Parental confirmation")).toBe("Confirmed");
    expect(labels(rows)).not.toContain("Phenotypic penetrance (for this MDE)");
    expect(labels(rows).slice(-3)).toEqual(["Scoring category", "Curated by", "Date added"]);
  });

  it("asks unaffected and alternative-cause probands their own questions, and compound hets their second variant", () => {
    const unaffected = probandFields(
      proband({ scoringMode: "unaffected", zygosity: "Compound heterozygous", clnUaf: { ...emptyProbandDraft().clnUaf, phenotypicPenetrance: "High" } }),
    );
    expect(valueOf(unaffected, "Phenotypic penetrance (for this MDE)")).toBe("High");
    expect(labels(unaffected)).toContain("2nd variant: Phase");
    expect(labels(unaffected)).not.toContain("Phenotype consistency");

    const alternative = probandFields(
      proband({ scoringMode: "alternative", clnAlt: { secondVariantGeneRelationship: "same-gene", severityCategory: "" } }),
    );
    expect(valueOf(alternative, "Alternative-cause variant location")).toBe("Same gene as VBC");
    expect(labels(alternative)).not.toContain("Phenotype severity vs. alternative cause");
  });
});

describe("caseControlFields", () => {
  it("spells out the CI answer, and asks parental confirmation only for de novo cases", () => {
    const rows = caseControlFields({ ...emptyCaseControl(), label: "Cohort", ciExcludes1: "yes", dnvStatus: "Is de novo" });
    expect(rows[0]).toEqual({ label: "Label", value: "Cohort" });
    expect(valueOf(rows, "95% CI excludes 1.0?")).toBe("Yes");
    expect(labels(rows)).toContain("Parental confirmation");
    expect(labels(caseControlFields(emptyCaseControl()))).not.toContain("Parental confirmation");
  });
});

describe("curated literature entries", () => {
  it("lists the demo sources as not yet applied, with their citations", () => {
    const store = openDemo();
    const entries = selectNotYetAppliedLiteratureEntries(store.getState());
    expect(entries.map((e) => [e.id, e.kind])).toEqual([
      ["demo-lit-1", "proband"],
      ["demo-lit-2", "proband"],
      ["demo-lit-3", "proband"],
      ["demo-lit-4", "case-control"],
    ]);
    // Same paper, same citation, so the two cards group together.
    expect(entries[0].dataSource).toMatch(/ID:29374233$/);
    expect(entries[1].dataSource).toBe(entries[0].dataSource);
    expect(entries[3].dataSource).toMatch(/ID:34112049$/);
    expect(selectAppliedLiteratureEntries(store.getState())).toEqual([]);
  });

  it("moves a source into the applied list", () => {
    const store = openDemo();
    store.dispatch(moveLiteratureEntryToClinicalLocus("demo-lit-1"));
    store.dispatch(moveLiteratureEntryToClinicalLocus("demo-lit-4"));
    const applied = selectAppliedLiteratureEntries(store.getState());
    expect(applied.map((e) => [e.kind, e.fields[0].value])).toEqual([
      ["proband", "Family A, individual II-2"],
      ["case-control", "Multi-centre HCM cohort vs. population controls"],
    ]);
    expect(applied[1].id).toBe("clnccs-active");
    expect(selectNotYetAppliedLiteratureEntries(store.getState()).map((e) => e.id)).toEqual(["demo-lit-2", "demo-lit-3"]);
  });

  it("knows every PMID curated for the variant", () => {
    const store = openDemo();
    expect(selectKnownPmids(store.getState()).sort()).toEqual(["29374233", "31447099", "34112049"]);
  });
});

describe("selectLiteratureSearchContext", () => {
  it("builds the search terms from the variant's notations", () => {
    const store = makeStore();
    store.dispatch(openRecord(DEMO_RESOLVED_VARIANT));
    expect(selectLiteratureSearchContext(store.getState())).toEqual({
      geneSymbol: "TP53",
      terms: ["215C>G", "215 C>G", "Pro72Arg", "P72R", "1042522", "7676154"],
      proteinChange: "p.Pro72Arg",
      rsid: "rs1042522",
      clinvarCitedPmids: [],
    });
  });
});

describe("candidate papers", () => {
  const paper = (pmid: string, year: string | null): CandidatePaper => ({
    pmid,
    title: null,
    authors: null,
    year,
    journal: null,
    foundVia: [],
    reviewStatus: "unreviewed",
    reviewedBy: null,
    reviewedAtMs: null,
    note: "",
  });

  it("sorts newest first, papers without a year last", () => {
    const sorted = [paper("1", "2001"), paper("2", null), paper("3", "2020"), paper("4", "n/a")].sort(byYearDesc);
    expect(sorted.map((p) => p.pmid)).toEqual(["3", "1", "2", "4"]);
  });

  it("keeps reference publications out of the list", () => {
    const store = openDemo();
    store.dispatch(manualPmidsAdded({ pmids: ["111", "222"], invalidCount: 0, knownPmids: [] }));
    store.dispatch(literatureCandidateReviewed({ pmid: "222", status: "reference-publication", wasHidden: false }));
    const { visible, hiddenReferencePublications } = selectCandidateLists(store.getState());
    expect(visible.map((c) => c.pmid)).toEqual(["111"]);
    expect(hiddenReferencePublications.map((c) => c.pmid)).toEqual(["222"]);
  });
});
