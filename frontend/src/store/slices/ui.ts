// Shell navigation state. Kept in the store (not a React context) so it
// resets with the record and any tab can switch tabs.
import { createSlice, isAnyOf, type PayloadAction } from "@reduxjs/toolkit";
import { recordOpened } from "../actions";
import type { TabId } from "../sections";
import {
  caseControlRemoved,
  caseControlSaved,
  closeCaseControlForm,
  closeProbandForm,
  openCaseControlForm,
  openNewProbandForm,
  openProbandForEdit,
  probandSaved,
} from "./clinical";

export interface UiState {
  activeTab: TabId;
  // The sidebar's narrow rail (w-12 instead of w-96).
  sidebarCollapsed: boolean;
  // A Clinical evidence form (proband or case-control) is open: follows
  // the clinical slice's open and close actions (extraReducers below).
  // While one is open on the Clinical tab the sidebar collapses to its
  // rail and offers "Hide while editing" (VAS:2224-2242).
  evidenceFormOpen: boolean;
  // The Variant Information panel's own show/hide toggle.
  variantInfoCollapsed: boolean;
  // A mode of inheritance the curator picked that waits for Confirm or
  // Cancel, because it changes how saved probands are scored
  // (store/modeOfInheritance.ts, VAS:1169-1190). null = nothing pending.
  pendingModeOfInheritance: string | null;
}

const initialState: UiState = {
  activeTab: "general-information",
  sidebarCollapsed: false,
  evidenceFormOpen: false,
  variantInfoCollapsed: false,
  pendingModeOfInheritance: null,
};

// The sidebar collapses for an open form only on the Clinical tab: the
// form stays open if the curator switches tabs, but the sidebar is the
// navigation everywhere else.
function formShowing(state: UiState): boolean {
  return state.evidenceFormOpen && state.activeTab === "clinical";
}

// The collapse follows the form opening and closing (and switching to and
// from Clinical while one is open), not a sticky preference. The toggles
// still override it until the next transition (VAS:2234-2242).
function followForm(state: UiState, change: () => void) {
  const before = formShowing(state);
  change();
  const after = formShowing(state);
  if (before !== after) state.sidebarCollapsed = after;
}

const uiSlice = createSlice({
  name: "ui",
  initialState,
  reducers: {
    setActiveTab(state, action: PayloadAction<TabId>) {
      followForm(state, () => {
        state.activeTab = action.payload;
      });
    },
    setSidebarCollapsed(state, action: PayloadAction<boolean>) {
      state.sidebarCollapsed = action.payload;
    },
    toggleVariantInfoCollapsed(state) {
      state.variantInfoCollapsed = !state.variantInfoCollapsed;
    },
    setPendingModeOfInheritance(state, action: PayloadAction<string | null>) {
      state.pendingModeOfInheritance = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      // A newly opened record starts on General Information.
      .addCase(recordOpened, () => initialState)
      // The clinical slice opens one form at a time, so one flag covers both.
      .addMatcher(isAnyOf(openNewProbandForm, openProbandForEdit, openCaseControlForm), (state) => {
        followForm(state, () => {
          state.evidenceFormOpen = true;
        });
      })
      .addMatcher(isAnyOf(closeProbandForm, probandSaved, closeCaseControlForm, caseControlSaved, caseControlRemoved), (state) => {
        followForm(state, () => {
          state.evidenceFormOpen = false;
        });
      });
  },
  selectors: {
    selectActiveTab: (state) => state.activeTab,
    selectSidebarCollapsed: (state) => state.sidebarCollapsed,
    // Whether to offer "Hide while editing" (only while a form is showing).
    selectEvidenceFormShowing: formShowing,
    selectVariantInfoCollapsed: (state) => state.variantInfoCollapsed,
    selectPendingModeOfInheritance: (state) => state.pendingModeOfInheritance,
  },
});

export const { setActiveTab, setSidebarCollapsed, toggleVariantInfoCollapsed, setPendingModeOfInheritance } = uiSlice.actions;
export const {
  selectActiveTab,
  selectSidebarCollapsed,
  selectEvidenceFormShowing,
  selectVariantInfoCollapsed,
  selectPendingModeOfInheritance,
} = uiSlice.selectors;

export default uiSlice;
