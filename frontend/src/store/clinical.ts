// Saving, removing and moving Clinical and Locus evidence (prototype
// ProbandFormPage.jsx:200-221, CaseControlFormPage.jsx:80-89,
// VAS:1224-1297). Each needs values from other slices (mode of
// inheritance, criteria document, exon presence), so it's a thunk that
// reads them and dispatches one clinical action carrying everything the
// clinical and audit slices need.
import { nanoid } from "@reduxjs/toolkit";
import {
  emptyCaseControl,
  emptyClnCcsExtra,
  type CaseControlInput,
  type ProbandRecord,
} from "../lib/curationDocument";
import { clnCcsDnvScore, clnTableFor } from "../lib/scoring";
import { curationSourceLabel } from "../lib/sourceDetail";
import type { AppThunk } from "./index";
import { caseControlRemoved, caseControlSaved, literatureEntryMoved, probandRemoved, probandSaved } from "./slices/clinical";

// The proband form's Save. Stamps the curation source on first save (kept
// on later edits, so it doesn't drift if the criteria document changes)
// and the CLN_AFF table on every save (needsMoiReview compares against
// it).
export function saveProband(): AppThunk {
  return (dispatch, getState) => {
    const state = getState();
    const { probandDraft, probandScoringMode, editingProbandId } = state.clinical;
    const modeOfInheritance = state.record.modeOfInheritance.value;
    const proband: ProbandRecord = {
      ...probandDraft,
      id: editingProbandId ?? `proband-${nanoid()}`,
      scoringMode: probandScoringMode,
      curatedAtMs: probandDraft.curatedAtMs || Date.now(),
      curatedBy: probandDraft.curatedBy || curationSourceLabel(state.record.specification.criteriaDocId, null) || "",
    };
    const table = clnTableFor(modeOfInheritance, proband);
    if (table) proband.clnTableAtSave = table;
    else delete proband.clnTableAtSave;
    dispatch(probandSaved({ proband, updated: editingProbandId !== null }));
  };
}

// The proband form's Remove from Clinical and Locus.
export function removeProbandFromClinicalLocus(probandId: string): AppThunk {
  return (dispatch, getState) => {
    const proband = getState().clinical.savedProbands.find((p) => p.id === probandId);
    if (proband) dispatch(probandRemoved(proband));
  };
}

// The case-control form's Save.
export function saveCaseControl(): AppThunk {
  return (dispatch, getState) => {
    const state = getState();
    const { caseControl } = state.clinical;
    dispatch(
      caseControlSaved({
        curatedAtMs: caseControl.curatedAtMs || Date.now(),
        curatedBy: caseControl.curatedBy || curationSourceLabel(state.record.specification.criteriaDocId, null) || "",
        updated: caseControl.saved,
        label: caseControl.label,
      }),
    );
  };
}

// The case-control form's Remove from Clinical and Locus, offered once the
// study is saved. The audit entry names CLN_DNV too when the study's de
// novo cases score.
export function removeCaseControlFromClinicalLocus(): AppThunk {
  return (dispatch, getState) => {
    const state = getState();
    const { generalComment, ...study } = state.clinical.caseControl;
    const { saved, ...data } = study;
    if (!saved) return;
    const dnvValue = clnCcsDnvScore(
      state.record.modeOfInheritance.value,
      {
        phenotypicSpecificity: data.dnvPhenotypicSpecificity,
        deNovoStatus: data.dnvStatus,
        parentalConfirmation: data.dnvParentalConfirmation,
        region: data.extra.dnvRegion,
        rate: data.extra.dnvRate,
      },
      { exonPresence: state.record.exonPresence },
    );
    dispatch(
      caseControlRemoved({
        entry: { id: `lit-clnccs-${nanoid()}`, kind: "case-control", source: data.source, generalComment, data },
        codes: dnvValue !== null ? "CLN_CCS, CLN_DNV" : "CLN_CCS",
      }),
    );
  };
}

// A Literature entry's Move to Clinical and Locus. The source's general
// comment comes along; a proband gets a new id and its CLN_AFF table
// stamped as if saved now.
export function moveLiteratureEntryToClinicalLocus(entryId: string): AppThunk {
  return (dispatch, getState) => {
    const state = getState();
    const entry = state.clinical.literatureOnlyEntries.find((e) => e.id === entryId);
    if (!entry) return;
    const label = entry.data.label || entry.source;
    if (entry.kind === "case-control") {
      const caseControl: CaseControlInput = {
        ...emptyCaseControl(),
        ...entry.data,
        extra: { ...emptyClnCcsExtra(), ...entry.data.extra },
        generalComment: entry.generalComment,
        saved: true,
      };
      dispatch(literatureEntryMoved({ entryId, label, caseControl }));
    } else {
      const proband: ProbandRecord = { ...entry.data, id: `proband-${nanoid()}`, generalComment: entry.generalComment };
      const table = clnTableFor(state.record.modeOfInheritance.value, proband);
      if (table) proband.clnTableAtSave = table;
      else delete proband.clnTableAtSave;
      dispatch(literatureEntryMoved({ entryId, label, proband }));
    }
  };
}
