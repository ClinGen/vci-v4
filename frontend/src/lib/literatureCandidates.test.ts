import { describe, expect, it } from "vitest";
import { collectKnownPmids } from "./literatureCandidates";
import { buildVariantSearchTerms } from "./literatureSearch";

describe("collectKnownPmids", () => {
  it("collects PMIDs from saved probands, the saved study and not-yet-applied sources of either kind", () => {
    const known = collectKnownPmids({
      savedProbands: [
        { source: "PMID", sourceDetail: { pmid: " 111 " } },
        // A lab source's leftover PMID doesn't count.
        { source: "Clinical Lab", sourceDetail: { pmid: "999" } },
      ],
      clnCcsSaved: true,
      clnCcsSourcePmid: "222",
      literatureOnlyEntries: [{ data: { sourceDetail: { pmid: "333" } } }, { data: { sourcePmid: "444" } }],
    });
    expect(Array.from(known).sort()).toEqual(["111", "222", "333", "444"]);
  });

  it("ignores an unsaved study", () => {
    expect(collectKnownPmids({ clnCcsSaved: false, clnCcsSourcePmid: "222" }).size).toBe(0);
  });
});

describe("buildVariantSearchTerms", () => {
  it("drops a Community Standard Title's trailing protein change from the coding term", () => {
    expect(buildVariantSearchTerms({ codingChange: "NM_000546.6(TP53):c.215C>G (p.Pro72Arg)" })).toEqual(["215C>G", "215 C>G"]);
  });
});
