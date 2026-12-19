// Clinical and Locus inputs: the curation document's clinical section
// (lib/curationDocument.ts: saved probands, the case-control study, the
// per-code Summary comments, ND/NA choices), the Literature tab's
// not-yet-scored sources (the document's literature.literatureOnlyEntries;
// kept here because removing a proband or study moves it there and moving
// an entry back restores it), and the state of the two evidence forms
// (prototype VAS:811-883, 1160-1385, 1799-1809).
//
// Scores are derived in store/selectors/clinical.ts. Save and complete
// status live in the status slice.
//
// Saving and removing evidence, and moving Literature entries in, need
// values from other slices (mode of inheritance, criteria document), so
// they go through the thunks in store/clinical.ts; the actions they
// dispatch carry everything the audit slice logs.
//
// Form visibility: the proband and case-control forms replace the
// Clinical tab's content while open, one at a time. Opening one closes the
// other. The ui slice follows the open and close actions to collapse the
// sidebar (slices/ui.ts).
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import {
  emptyClinicalSlice,
  emptyProbandDraft,
  type CaseControlFields,
  type CaseControlInput,
  type ClinicalCommentCode,
  type ClinicalSlice,
  type ClnCcsExtraInput,
  type CodeOverrideStatus,
  type LiteratureOnlyEntry,
  type ProbandRecord,
  type ProbandScoringMode,
} from "../../lib/curationDocument";
import { DEMO_LITERATURE_ONLY_ENTRIES } from "../../lib/demoLiteratureEntries";
import { auditStamp, recordOpened, type AuditStamp } from "../actions";

export interface ClinicalState extends ClinicalSlice {
  literatureOnlyEntries: LiteratureOnlyEntry[];
  // The proband form's working copy. A new, unsaved draft survives closing
  // the form ("Add proband data" resumes it); an abandoned edit doesn't.
  probandDraft: ProbandRecord;
  probandScoringMode: ProbandScoringMode;
  // The saved proband the form is editing; null = the form adds a new one.
  editingProbandId: string | null;
  showProbandForm: boolean;
  showCaseControlForm: boolean;
}

function freshClinical(): ClinicalState {
  return {
    ...emptyClinicalSlice(),
    // Until sources come from other records, every record starts with the
    // demo entries (lib/demoLiteratureEntries.ts).
    literatureOnlyEntries: [...DEMO_LITERATURE_ONLY_ENTRIES],
    probandDraft: emptyProbandDraft(),
    probandScoringMode: "affected",
    editingProbandId: null,
    showProbandForm: false,
    showCaseControlForm: false,
  };
}

// The proband record's nested groups, edited one field at a time.
export type ProbandDraftGroup = "sourceDetail" | "compoundHetVariant" | "clnAff" | "clnDnv" | "locPhe" | "locSeg" | "clnUaf" | "clnAlt";

// The case-control inputs set straight from a text or select control.
export type CaseControlTextField = Exclude<keyof CaseControlFields, "curatedAtMs"> | "generalComment";

export interface ProbandSavedPayload {
  // The complete record, stamped (store/clinical.ts saveProband).
  proband: ProbandRecord;
  // An edit of a saved proband rather than a new one.
  updated: boolean;
}

export interface CaseControlSavedPayload {
  curatedAtMs: number;
  curatedBy: string;
  updated: boolean;
  // The study's label, for the audit entry.
  label: string;
}

export interface CaseControlRemovedPayload {
  entry: LiteratureOnlyEntry;
  // The codes the study contributed, for the audit entry.
  codes: string;
}

export type LiteratureEntryMovedPayload =
  | { entryId: string; label: string; proband: ProbandRecord; caseControl?: undefined }
  | { entryId: string; label: string; caseControl: CaseControlInput; proband?: undefined };

const withStamp = <P,>(payload: P) => ({ payload, meta: auditStamp() });

function closeProband(state: ClinicalState) {
  state.showProbandForm = false;
  // Resuming an abandoned edit later would add a duplicate on save rather
  // than update the original, which is untouched.
  if (state.editingProbandId !== null) resetProbandDraft(state);
  state.editingProbandId = null;
}

function resetProbandDraft(state: ClinicalState) {
  state.probandDraft = emptyProbandDraft();
  state.probandScoringMode = "affected";
}

const clinicalSlice = createSlice({
  name: "clinical",
  initialState: freshClinical(),
  reducers: {
    // --- Proband form
    setProbandDraft(state, action: PayloadAction<ProbandRecord>) {
      state.probandDraft = action.payload;
    },
    // Top-level fields; nested groups use updateProbandDraftGroup.
    updateProbandDraft(state, action: PayloadAction<Partial<ProbandRecord>>) {
      Object.assign(state.probandDraft, action.payload);
    },
    probandDraftGroupUpdated(state, action: PayloadAction<{ group: ProbandDraftGroup; field: string; value: unknown }>) {
      const { group, field, value } = action.payload;
      (state.probandDraft[group] as Record<string, unknown>)[field] = value;
    },
    setProbandScoringMode(state, action: PayloadAction<ProbandScoringMode>) {
      state.probandScoringMode = action.payload;
    },
    // "Add proband data": resumes an unsaved draft if there is one.
    openNewProbandForm(state) {
      state.showCaseControlForm = false;
      state.editingProbandId = null;
      state.showProbandForm = true;
    },
    // The pencil on a saved proband's column.
    openProbandForEdit(state, action: PayloadAction<ProbandRecord>) {
      const proband = action.payload;
      state.showCaseControlForm = false;
      state.probandDraft = proband;
      state.probandScoringMode = proband.scoringMode ?? "affected";
      state.editingProbandId = proband.id;
      state.showProbandForm = true;
    },
    closeProbandForm(state) {
      closeProband(state);
    },
    // Clears an unsaved new draft (the notice under "Add proband data").
    discardProbandDraft(state) {
      resetProbandDraft(state);
    },
    // Audit-logged as "Proband saved" or "Proband updated".
    probandSaved: {
      reducer(state, action: PayloadAction<ProbandSavedPayload, string, AuditStamp>) {
        const { proband, updated } = action.payload;
        if (updated) {
          state.savedProbands = state.savedProbands.map((p) => (p.id === proband.id ? proband : p));
        } else {
          state.savedProbands.push(proband);
        }
        resetProbandDraft(state);
        state.editingProbandId = null;
        state.showProbandForm = false;
      },
      prepare: (payload: ProbandSavedPayload) => withStamp(payload),
    },
    // Removing doesn't delete the evidence: it stops counting here and
    // reappears on the Literature tab, ready to move back. The form closes
    // itself after (closeProbandForm). Audit-logged as "Removed proband
    // from Clinical and Locus".
    probandRemoved: {
      reducer(state, action: PayloadAction<ProbandRecord, string, AuditStamp>) {
        const proband = action.payload;
        if (!state.savedProbands.some((p) => p.id === proband.id)) return;
        state.literatureOnlyEntries.push({
          id: `lit-${proband.id}`,
          kind: "proband",
          source: proband.source,
          generalComment: proband.generalComment,
          data: proband,
        });
        state.savedProbands = state.savedProbands.filter((p) => p.id !== proband.id);
      },
      prepare: (proband: ProbandRecord) => withStamp(proband),
    },

    // --- Case-control study
    setCaseControlField(state, action: PayloadAction<{ field: CaseControlTextField; value: string }>) {
      state.caseControl[action.payload.field] = action.payload.value;
    },
    setCaseControlExtraField(state, action: PayloadAction<{ field: keyof ClnCcsExtraInput; value: string }>) {
      state.caseControl.extra[action.payload.field] = action.payload.value;
    },
    openCaseControlForm(state) {
      if (state.showProbandForm) closeProband(state);
      state.showCaseControlForm = true;
    },
    // The form edits the study in place, so closing keeps what was typed.
    closeCaseControlForm(state) {
      state.showCaseControlForm = false;
    },
    // Audit-logged as "Case-control study saved" or "Case-control study
    // updated".
    caseControlSaved: {
      reducer(state, action: PayloadAction<CaseControlSavedPayload, string, AuditStamp>) {
        state.caseControl.curatedAtMs = action.payload.curatedAtMs;
        state.caseControl.curatedBy = action.payload.curatedBy;
        state.caseControl.saved = true;
        state.showCaseControlForm = false;
      },
      prepare: (payload: CaseControlSavedPayload) => withStamp(payload),
    },
    // Like removing a proband: the study moves to the Literature tab and
    // the record's study is cleared. Audit-logged as "Removed case-control
    // study from Clinical and Locus".
    caseControlRemoved: {
      reducer(state, action: PayloadAction<CaseControlRemovedPayload, string, AuditStamp>) {
        state.literatureOnlyEntries.push(action.payload.entry);
        state.caseControl = emptyClinicalSlice().caseControl;
        state.showCaseControlForm = false;
      },
      prepare: (payload: CaseControlRemovedPayload) => withStamp(payload),
    },

    // --- Literature entries
    // A proband entry joins the saved probands; a case-control entry
    // becomes the record's (saved) study, replacing any study already
    // there, as in the prototype. Audit-logged as "Moved literature
    // evidence into Clinical and Locus".
    literatureEntryMoved: {
      reducer(state, action: PayloadAction<LiteratureEntryMovedPayload, string, AuditStamp>) {
        const { entryId, proband, caseControl } = action.payload;
        if (!state.literatureOnlyEntries.some((e) => e.id === entryId)) return;
        if (proband) state.savedProbands.push(proband);
        if (caseControl) state.caseControl = caseControl;
        state.literatureOnlyEntries = state.literatureOnlyEntries.filter((e) => e.id !== entryId);
      },
      prepare: (payload: LiteratureEntryMovedPayload) => withStamp(payload),
    },

    // --- Tab-level inputs
    setEvidenceOverrideStatus(state, action: PayloadAction<{ code: string; status: CodeOverrideStatus }>) {
      state.evidenceOverrides[action.payload.code] = action.payload.status;
    },
    setClinicalCodeComment(state, action: PayloadAction<{ code: ClinicalCommentCode; value: string }>) {
      state.codeComments[action.payload.code] = action.payload.value;
    },
  },
  extraReducers: (builder) => {
    builder.addCase(recordOpened, () => freshClinical());
  },
  selectors: {
    selectClinical: (state) => state,
    selectCaseControl: (state) => state.caseControl,
    selectProbandDraft: (state) => state.probandDraft,
    selectProbandScoringMode: (state) => state.probandScoringMode,
    selectEditingProbandId: (state) => state.editingProbandId,
    selectShowProbandForm: (state) => state.showProbandForm,
    selectShowCaseControlForm: (state) => state.showCaseControlForm,
    selectCodeComments: (state) => state.codeComments,
    selectEvidenceOverrides: (state) => state.evidenceOverrides,
    // "score" unless the curator chose ND or NA.
    selectEvidenceOverrideStatus: (state, code: string): CodeOverrideStatus => state.evidenceOverrides[code] ?? "score",
    selectLiteratureOnlyEntries: (state) => state.literatureOnlyEntries,
  },
});

export const {
  setProbandDraft,
  updateProbandDraft,
  probandDraftGroupUpdated,
  setProbandScoringMode,
  openNewProbandForm,
  openProbandForEdit,
  closeProbandForm,
  discardProbandDraft,
  probandSaved,
  probandRemoved,
  setCaseControlField,
  setCaseControlExtraField,
  openCaseControlForm,
  closeCaseControlForm,
  caseControlSaved,
  caseControlRemoved,
  literatureEntryMoved,
  setEvidenceOverrideStatus,
  setClinicalCodeComment,
} = clinicalSlice.actions;

// One field of a nested group of the proband draft (the prototype's
// updateDraftGroup), typed by group.
export function updateProbandDraftGroup<G extends ProbandDraftGroup, F extends keyof ProbandRecord[G] & string>(
  group: G,
  field: F,
  value: ProbandRecord[G][F],
) {
  return probandDraftGroupUpdated({ group, field, value });
}

export const {
  selectClinical,
  selectCaseControl,
  selectProbandDraft,
  selectProbandScoringMode,
  selectEditingProbandId,
  selectShowProbandForm,
  selectShowCaseControlForm,
  selectCodeComments,
  selectEvidenceOverrides,
  selectEvidenceOverrideStatus,
  selectLiteratureOnlyEntries,
} = clinicalSlice.selectors;

export default clinicalSlice;
