// The record's audit trail (system notes) and internal notes, both
// append-only: nothing edits or removes an entry (VAS:127-169).
//
// Tabs log with logAudit({ action, detail, codes }). Actions the prototype
// always logs alongside a state change (marking complete, reopening, saving
// a section's evidence, setting exon presence, gnomAD, Ensembl VEP, Linked
// Data Hub and ClinVar same-codon results, the POP_FRQ −6.0 decision,
// saving, removing and moving Clinical evidence, the Predicted Effect
// variant type's suggestion, confirmation and switch, editing functional
// evidence and informative variants, saving the summary statement, the
// Allele Registry requery and ClinVar results, opening a literature search,
// adding PMIDs and reviewing candidate papers) are logged here from that
// same action, so one dispatch changes both.
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { PE_VARIANT_TYPE_LABEL } from "../../lib/referenceData";
import { EXON_PRESENCE_LABEL, POP_FRQ_OTHER_SOURCE_PLP_OPTIONS } from "../../lib/scoring";
import { formatSignedScore } from "../../lib/utils";
import { recordOpened, auditStamp, variantTypeSwitchConfirmed, type AuditStamp } from "../actions";
import { caseControlRemoved, caseControlSaved, literatureEntryMoved, probandRemoved, probandSaved } from "./clinical";
import { clinvarFetchSucceeded } from "./clinvar";
import { literatureCandidateReviewed, literatureSearchLinkOpened, manualPmidsAdded } from "./literature";
import { gnomadFetchNotFound, gnomadFetchSucceeded, setPopFrqOtherSourcePlp } from "./population";
import {
  codonVariantsFetchSucceeded,
  functionalEvidenceEdited,
  informativeVariantEdited,
  ldhFetchSucceeded,
  transcriptsFetchSucceeded,
  variantTypeConfirmed,
  variantTypeSuggested,
} from "./predictedEffect";
import { setExonPresence, variantResolved } from "./record";
import { autoReopen, markComplete, publishSectionScore, unmarkComplete } from "./status";
import { summaryStatementSaved } from "./summary";

// Placeholder names until Clerk sign-in (Phase 3) supplies the user.
export const CURATOR_NAME = "N. Curator";
export const SYSTEM_NAME = "System";

export interface AuditEntry {
  id: string;
  at: string; // ISO 8601
  who: string;
  action: string;
  detail: string;
  // The evidence code(s) the action affected, shown in their own column.
  codes: string;
}

// Curator-to-curator notes. Threaded through parentId; can tag an evidence
// code and a source already in the record.
export interface PrivateNote {
  id: string;
  at: string; // ISO 8601
  who: string;
  text: string;
  parentId: string | null;
  code: string;
  source: string;
}

export interface AuditState {
  entries: AuditEntry[];
  privateNotes: PrivateNote[];
}

export interface LogAuditPayload {
  action: string;
  detail?: string;
  codes?: string;
}

export interface NoteTags {
  parentId?: string | null;
  code?: string;
  source?: string;
}

// The prototype's time column: "YYYY-MM-DD HH:MM" in UTC.
export function formatAuditTime(at: string): string {
  return at.slice(0, 16).replace("T", " ");
}

function entry(stamp: AuditStamp, who: string, action: string, detail = "", codes = ""): AuditEntry {
  return { id: stamp.id, at: stamp.at, who, action, detail, codes };
}

// "Missense"; "none" for a cleared type.
function variantTypeLabel(variantType: string): string {
  return PE_VARIANT_TYPE_LABEL[variantType] || "none";
}

const initialState: AuditState = { entries: [], privateNotes: [] };

const auditSlice = createSlice({
  name: "audit",
  initialState,
  reducers: {
    logAudit: {
      reducer(state, action: PayloadAction<Required<LogAuditPayload>, string, AuditStamp>) {
        const { action: what, detail, codes } = action.payload;
        state.entries.push(entry(action.meta, CURATOR_NAME, what, detail, codes));
      },
      prepare({ action, detail = "", codes = "" }: LogAuditPayload) {
        return { payload: { action, detail, codes }, meta: auditStamp() };
      },
    },
    // Ignores blank notes, like the prototype's composer.
    addPrivateNote: {
      reducer(state, action: PayloadAction<Required<NoteTags> & { text: string }, string, AuditStamp>) {
        const { text, parentId, code, source } = action.payload;
        if (!text) return;
        state.privateNotes.push({ id: action.meta.id, at: action.meta.at, who: CURATOR_NAME, text, parentId, code, source });
      },
      prepare(text: string, { parentId = null, code = "", source = "" }: NoteTags = {}) {
        return { payload: { text: text.trim(), parentId, code, source }, meta: auditStamp() };
      },
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(recordOpened, (_state, action) => {
        const { resolved } = action.payload;
        return {
          entries: [
            entry(
              action.meta.created,
              SYSTEM_NAME,
              "Record created",
              [resolved.caid, resolved.communityStandardTitle].filter(Boolean).join(" / "),
            ),
            entry(action.meta.opened, CURATOR_NAME, "Opened record"),
          ],
          privateNotes: [],
        };
      })
      .addCase(markComplete, (state, action) => {
        state.entries.push(entry(action.meta, CURATOR_NAME, "Marked complete", action.payload.label, action.payload.codes));
      })
      .addCase(unmarkComplete, (state, action) => {
        state.entries.push(entry(action.meta, CURATOR_NAME, "Reopened for editing", action.payload.label, action.payload.codes));
      })
      .addCase(autoReopen, (state, action) => {
        // The prototype puts this explanation in the Code(s) column (VAS:261).
        state.entries.push(
          entry(action.meta, CURATOR_NAME, "Reopened automatically", action.payload.label, "data changed after being marked complete"),
        );
      })
      .addCase(publishSectionScore, (state, action) => {
        // Names the published score, not just "saved" (VAS:1849-1861).
        const { label, codes = "", score } = action.payload;
        const scoreText = score
          ? `${score.code} = ${formatSignedScore(score.value)}`
          : "no single score available yet for this variant type";
        state.entries.push(entry(action.meta, CURATOR_NAME, "Evidence saved", label, `${codes} — ${scoreText}`));
      })
      .addCase(setExonPresence, (state, action) => {
        const { value, tabLabel } = action.payload;
        state.entries.push(
          entry(action.meta, CURATOR_NAME, "Exon presence set", `${EXON_PRESENCE_LABEL[value] || "cleared"} (answered on ${tabLabel})`),
        );
      })
      // The prototype attributes fetches to the curator too (VAS:432, 453).
      .addCase(gnomadFetchSucceeded, (state, action) => {
        const { variantId, datasetId } = action.payload.result;
        state.entries.push(entry(action.meta, CURATOR_NAME, "gnomAD data fetched", `${variantId} (${datasetId})`));
      })
      .addCase(gnomadFetchNotFound, (state, action) => {
        state.entries.push(
          entry(action.meta, CURATOR_NAME, "gnomAD queried — variant not found", `${action.payload.variantId} (POP_FRQ set to "No FAF available")`),
        );
      })
      // The chosen answer, with its outcome in the Code(s) column
      // (PopulationObservationsSection.jsx:166-171).
      .addCase(setPopFrqOtherSourcePlp, (state, action) => {
        const option = POP_FRQ_OTHER_SOURCE_PLP_OPTIONS.find((o) => o.key === action.payload);
        if (option) state.entries.push(entry(action.meta, CURATOR_NAME, "POP_FRQ −6.0 decision", option.label, option.outcome));
      })
      // Clinical and Locus evidence (ProbandFormPage.jsx:212-216,
      // CaseControlFormPage.jsx:88, VAS:1252-1297).
      .addCase(probandSaved, (state, action) => {
        const { proband, updated } = action.payload;
        state.entries.push(entry(action.meta, CURATOR_NAME, updated ? "Proband updated" : "Proband saved", proband.label || "(unlabeled)"));
      })
      .addCase(probandRemoved, (state, action) => {
        state.entries.push(entry(action.meta, CURATOR_NAME, "Removed proband from Clinical and Locus", action.payload.label || "(unlabeled)"));
      })
      .addCase(caseControlSaved, (state, action) => {
        const { label, updated } = action.payload;
        state.entries.push(
          entry(action.meta, CURATOR_NAME, updated ? "Case-control study updated" : "Case-control study saved", label || "(unlabeled)"),
        );
      })
      .addCase(caseControlRemoved, (state, action) => {
        state.entries.push(entry(action.meta, CURATOR_NAME, "Removed case-control study from Clinical and Locus", "", action.payload.codes));
      })
      .addCase(literatureEntryMoved, (state, action) => {
        state.entries.push(entry(action.meta, CURATOR_NAME, "Moved literature evidence into Clinical and Locus", action.payload.label));
      })
      // Predicted Effect's external data (VAS:494, 720-723).
      .addCase(transcriptsFetchSucceeded, (state, action) => {
        state.entries.push(entry(action.meta, CURATOR_NAME, "Transcript tables fetched via Ensembl VEP", action.payload.genomicHgvs));
      })
      .addCase(ldhFetchSucceeded, (state, action) => {
        const { caid, result, backfilledClinvarId } = action.payload;
        const clinvarNote = backfilledClinvarId
          ? `; also backfilled ClinVar Variation ID ${backfilledClinvarId} (Allele Registry hadn't provided one)`
          : "";
        state.entries.push(
          entry(
            action.meta,
            CURATOR_NAME,
            "In silico predictors fetched via ClinGen LDH",
            `CAID ${caid} (${Object.keys(result.predictors).length} tools)${clinvarNote}`,
          ),
        );
      })
      // Informative Variants' ClinVar same-codon search (VAS:692).
      .addCase(codonVariantsFetchSucceeded, (state, action) => {
        const { geneSymbol, proteinChange, result } = action.payload;
        const count = `${result.length} other variant${result.length === 1 ? "" : "s"}`;
        state.entries.push(entry(action.meta, CURATOR_NAME, "ClinVar codon search fetched via NCBI E-utilities", `${geneSymbol} ${proteinChange} (${count})`));
      })
      // Predicted Effect's variant type (VAS:1020-1025,
      // PredictedEffectSection.jsx:246).
      .addCase(variantTypeSuggested, (state, action) => {
        const { variantType, terms, transcriptId } = action.payload;
        state.entries.push(
          entry(
            action.meta,
            CURATOR_NAME,
            "Variant type suggested",
            `${variantTypeLabel(variantType)} from Ensembl VEP (${terms.join(", ")} on ${transcriptId}) — awaiting curator confirmation`,
          ),
        );
      })
      .addCase(variantTypeConfirmed, (state, action) => {
        state.entries.push(entry(action.meta, CURATOR_NAME, "Variant type confirmed", variantTypeLabel(action.payload)));
      })
      .addCase(variantTypeSwitchConfirmed, (state, action) => {
        const { from, to } = action.payload;
        state.entries.push(
          entry(action.meta, CURATOR_NAME, "Variant type changed", `${variantTypeLabel(from)} → ${variantTypeLabel(to)} (downstream data cleared)`),
        );
      })
      // Edits of saved Functional and Informative entries
      // (FunctionalDataSection.jsx:144, InformativeVariantsSection.jsx:71).
      .addCase(functionalEvidenceEdited, (state, action) => {
        const { what, codes } = action.payload;
        state.entries.push(entry(action.meta, CURATOR_NAME, "Functional evidence edited", what, codes));
      })
      .addCase(informativeVariantEdited, (state, action) => {
        const { entry: variant, codes } = action.payload;
        state.entries.push(entry(action.meta, CURATOR_NAME, "Informative variant edited", variant.variantId, codes));
      })
      // SummarySection.jsx:223.
      .addCase(summaryStatementSaved, (state, action) => {
        state.entries.push(entry(action.meta, CURATOR_NAME, "Summary statement saved"));
      })
      // General Information's lookups (VAS:310, 528).
      .addCase(variantResolved, (state, action) => {
        const { caid, clinvarId } = action.payload.resolved;
        state.entries.push(
          entry(action.meta, CURATOR_NAME, "Variant resolved via ClinGen Allele Registry", `${caid}${clinvarId ? ` (ClinVar ${clinvarId})` : ""}`),
        );
      })
      .addCase(clinvarFetchSucceeded, (state, action) => {
        const { variationId, result } = action.payload;
        state.entries.push(
          entry(
            action.meta,
            CURATOR_NAME,
            "ClinVar data fetched via NCBI E-utilities",
            `Variation ID ${variationId} (${result.submissions.length} germline submissions)`,
          ),
        );
      })
      // The Literature tab (VAS:611, 630-634, 665).
      .addCase(literatureSearchLinkOpened, (state, action) => {
        state.entries.push(entry(action.meta, CURATOR_NAME, "Literature search opened", action.payload.label));
      })
      .addCase(manualPmidsAdded, (state, action) => {
        const { pmids, invalidCount } = action.payload;
        const skipped = invalidCount > 0 ? `${invalidCount} entr${invalidCount === 1 ? "y" : "ies"} skipped (not a valid PMID)` : "";
        state.entries.push(entry(action.meta, CURATOR_NAME, "Literature PMIDs added manually", pmids.join(", "), skipped));
      })
      .addCase(literatureCandidateReviewed, (state, action) => {
        const { pmid, status, wasHidden } = action.payload;
        const what =
          status === "reference-publication"
            ? "Marked as reference publication (hidden VCI-wide)"
            : wasHidden
              ? "Un-hid reference publication (VCI-wide)"
              : "Literature candidate reviewed";
        state.entries.push(entry(action.meta, CURATOR_NAME, what, `PMID ${pmid}`, status));
      });
  },
  selectors: {
    selectAuditEntries: (state) => state.entries,
    selectPrivateNotes: (state) => state.privateNotes,
  },
});

export const { logAudit, addPrivateNote } = auditSlice.actions;
export const { selectAuditEntries, selectPrivateNotes } = auditSlice.selectors;

export default auditSlice;
