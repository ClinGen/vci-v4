// Changing the record's mode of inheritance (General Information,
// VAS:1163-1190, GeneralInformationSection.jsx:101-119).
//
// A change applies at once unless saved probands would be scored from a
// different CLN_AFF table under the new inheritance pattern (needsMoiReview
// in lib/scoring.ts). Then it waits as pendingModeOfInheritance (ui slice)
// until the curator confirms, which also reopens a completed Clinical tab.
import { needsMoiReview, type Proband } from "../lib/scoring";
import type { AppThunk, RootState } from "./index";
import { selectSavedProbands } from "./selectors/clinical";
import { logAudit } from "./slices/audit";
import { setModeOfInheritance } from "./slices/record";
import { unmarkComplete } from "./slices/status";
import { setPendingModeOfInheritance } from "./slices/ui";

export function countProbandsNeedingMoiReview(probands: readonly Proband[], modeOfInheritance: string): number {
  return probands.filter((proband) => needsMoiReview(proband, modeOfInheritance)).length;
}

// How many saved probands the pending change affects (0 when none pends).
export function selectPendingMoiAffectedCount(state: RootState): number {
  const pending = state.ui.pendingModeOfInheritance;
  return pending === null ? 0 : countProbandsNeedingMoiReview(selectSavedProbands(state), pending);
}

export function requestModeOfInheritanceChange(value: string): AppThunk {
  return (dispatch, getState) => {
    if (countProbandsNeedingMoiReview(selectSavedProbands(getState()), value) > 0) {
      dispatch(setPendingModeOfInheritance(value));
    } else {
      dispatch(setModeOfInheritance(value));
      dispatch(logAudit({ action: "Mode of inheritance set", detail: value }));
    }
  };
}

export function confirmModeOfInheritanceChange(): AppThunk {
  return (dispatch, getState) => {
    const state = getState();
    const next = state.ui.pendingModeOfInheritance;
    if (next === null) return;
    const previous = state.record.modeOfInheritance.value;
    const count = selectPendingMoiAffectedCount(state);
    dispatch(setModeOfInheritance(next));
    if (state.status.clinical.complete) {
      dispatch(unmarkComplete({ section: "clinical", label: "Clinical and Locus Evidence", codes: "CLN_AFF" }));
    }
    dispatch(
      logAudit({
        action: "Mode of inheritance changed",
        detail: `${previous} → ${next} (${count} proband${count === 1 ? "" : "s"} now need review)`,
      }),
    );
    dispatch(setPendingModeOfInheritance(null));
  };
}

export function cancelModeOfInheritanceChange(): AppThunk {
  return (dispatch) => {
    dispatch(setPendingModeOfInheritance(null));
  };
}
