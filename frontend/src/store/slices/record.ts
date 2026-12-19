// Record-level inputs shared by every tab: the variant, the condition,
// mode of inheritance, the criteria document and the exon-presence answer.
// Names follow lib/curationDocument.ts (condition.label is the prototype's
// diseaseTerm, specification.criteriaDocId its criteriaDoc).
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { ResolvedVariant } from "../../lib/variantResolver";
import type { CurationDocument } from "../../lib/curationDocument";
import { recordOpened, auditStamp, type AuditStamp } from "../actions";
import { transcriptsFetchSucceeded, type LookupStatus } from "./predictedEffect";

// "" until answered. Options and labels: EXON_PRESENCE_OPTIONS in lib/scoring.ts.
export type ExonPresence = "" | "all" | "most" | "few";

// The Allele Registry lookup's status, for General Information's External
// Data Sources panel. The variant search ran the lookup before the record
// opened (a successful lookup is required to open one), so a record opens
// with it succeeded at the time it opened (prototype VAS:285, 297);
// Requery runs it again (store/generalInformation.ts).
export interface AlleleRegistryLookup {
  status: LookupStatus;
  error: string;
  // When the variant was last resolved (ms).
  fetchedAt: number | null;
}

export interface RecordState {
  // The Allele Registry lookup the record was opened with, or the latest
  // requery's.
  resolvedVariant: ResolvedVariant | null;
  alleleRegistry: AlleleRegistryLookup;
  // The variant's display title (the document's variant.communityStandardTitle).
  // Starts from the Registry's title (VAS:123-125); the MANE Select
  // transcript's title replaces it once transcripts load.
  variantHgvs: string;
  condition: CurationDocument["condition"];
  specification: CurationDocument["specification"];
  modeOfInheritance: CurationDocument["modeOfInheritance"];
  // Is the exon containing the variant present in all, most or few
  // clinically-relevant transcripts? One answer shared by Clinical and
  // Predicted Effect, kept outside either tab's inputs so resetting one
  // doesn't clear it (VAS:978-993).
  exonPresence: ExonPresence;
  // Label of the tab it was last answered on, shown on the other tab.
  exonPresenceSetOn: string;
}

function initialVariantHgvs(resolved: ResolvedVariant | null): string {
  return resolved?.communityStandardTitle || resolved?.genomicHgvsByBuild?.GRCh38 || resolved?.caid || "";
}

function freshRecord(resolved: ResolvedVariant | null, openedAt: number | null = null): RecordState {
  return {
    resolvedVariant: resolved,
    alleleRegistry: resolved ? { status: "success", error: "", fetchedAt: openedAt } : { status: "idle", error: "", fetchedAt: null },
    variantHgvs: initialVariantHgvs(resolved),
    condition: { label: "", mondoId: null },
    specification: { svcVersion: "4.0", criteriaDocId: "" },
    modeOfInheritance: { value: "", otherText: "" },
    exonPresence: "",
    exonPresenceSetOn: "",
  };
}

const recordSlice = createSlice({
  name: "record",
  initialState: freshRecord(null),
  reducers: {
    setVariantHgvs(state, action: PayloadAction<string>) {
      state.variantHgvs = action.payload;
    },
    setDiseaseTerm(state, action: PayloadAction<string>) {
      state.condition.label = action.payload;
    },
    // Not audit-logged here: the prototype logs MOI changes in its
    // request/confirm flow on General Information, which dispatches logAudit.
    setModeOfInheritance(state, action: PayloadAction<string>) {
      state.modeOfInheritance.value = action.payload;
    },
    setOtherInheritanceText(state, action: PayloadAction<string>) {
      state.modeOfInheritance.otherText = action.payload;
    },
    // No UI sets this yet (the prototype removed its CSpec picker for now).
    setCriteriaDoc(state, action: PayloadAction<string>) {
      state.specification.criteriaDocId = action.payload;
    },
    // Audit-logged as "Exon presence set" by the audit slice.
    setExonPresence: {
      reducer(state, action: PayloadAction<{ value: ExonPresence; tabLabel: string }, string, AuditStamp>) {
        state.exonPresence = action.payload.value;
        state.exonPresenceSetOn = action.payload.value ? action.payload.tabLabel : "";
      },
      prepare(payload: { value: ExonPresence; tabLabel: string }) {
        return { payload, meta: auditStamp() };
      },
    },
    // --- Allele Registry requery (VAS:299-313)
    alleleRegistryRequeryStarted(state) {
      state.alleleRegistry.status = "loading";
      state.alleleRegistry.error = "";
    },
    // The fresh lookup replaces the variant, and its title becomes the
    // variant's title again. Audit-logged as "Variant resolved via ClinGen
    // Allele Registry".
    variantResolved: {
      reducer(state, action: PayloadAction<{ resolved: ResolvedVariant; fetchedAt: number }, string, AuditStamp>) {
        const { resolved, fetchedAt } = action.payload;
        state.resolvedVariant = resolved;
        state.variantHgvs = initialVariantHgvs(resolved);
        state.alleleRegistry = { status: "success", error: "", fetchedAt };
      },
      prepare(payload: { resolved: ResolvedVariant; fetchedAt: number }) {
        return { payload, meta: auditStamp() };
      },
    },
    // Keeps the variant the record has.
    alleleRegistryRequeryFailed(state, action: PayloadAction<string>) {
      state.alleleRegistry.status = "error";
      state.alleleRegistry.error = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(recordOpened, (_state, action) => freshRecord(action.payload.resolved, Date.parse(action.meta.opened.at)))
      // The MANE Select RefSeq transcript's full title (transcript, gene,
      // coding and protein change) becomes the variant's title once
      // transcripts load (VAS:483-493).
      .addCase(transcriptsFetchSucceeded, (state, action) => {
        const maneRow = action.payload.result.refSeqTranscripts.find((t) => t.mane);
        if (maneRow) state.variantHgvs = maneRow.communityStandardTitle;
      });
  },
  selectors: {
    selectResolvedVariant: (state) => state.resolvedVariant,
    selectAlleleRegistryLookup: (state) => state.alleleRegistry,
    selectVariantHgvs: (state) => state.variantHgvs,
    selectModeOfInheritance: (state) => state.modeOfInheritance,
    selectDiseaseTerm: (state) => state.condition.label,
    selectCriteriaDoc: (state) => state.specification.criteriaDocId,
    selectExonPresence: (state) => state.exonPresence,
    selectExonPresenceSetOn: (state) => state.exonPresenceSetOn,
    // The gate on General Information, Population, Clinical, Predicted
    // Effect, Functional and Informative: nothing is scored until mode of
    // inheritance is set, and "Other" needs its free text (VAS:1391-1393).
    selectInheritanceSet: (state) => {
      const { value, otherText } = state.modeOfInheritance;
      return value.trim().length > 0 && (value !== "Other" || otherText.trim().length > 0);
    },
  },
});

export const {
  setVariantHgvs,
  setDiseaseTerm,
  setModeOfInheritance,
  setOtherInheritanceText,
  setCriteriaDoc,
  setExonPresence,
  alleleRegistryRequeryStarted,
  variantResolved,
  alleleRegistryRequeryFailed,
} = recordSlice.actions;

export const {
  selectResolvedVariant,
  selectAlleleRegistryLookup,
  selectVariantHgvs,
  selectModeOfInheritance,
  selectDiseaseTerm,
  selectCriteriaDoc,
  selectExonPresence,
  selectExonPresenceSetOn,
  selectInheritanceSet,
} = recordSlice.selectors;

export default recordSlice;
