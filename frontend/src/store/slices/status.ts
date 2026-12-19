// Per-section save and completion status, keyed by tab id.
//
// - savedSnapshot: the section's inputs as a canonical string at its last
//   Save Evidence (null = not saved since the last reset). "Evidence saved"
//   means the live inputs still match it, so any edit after saving shows as
//   unsaved (VAS:1032-1159). "Ever saved" is savedSnapshot !== null.
// - scoringActive: Start Scoring was clicked (Population and Predicted
//   Effect only; the other sections have no Start Scoring step). The
//   sidebar shows those two as In progress from then on (VAS:1817-1824),
//   and Functional and Informative wait for Predicted Effect's.
// - complete: the Tab Completed checkbox.
// - autoReopened: the section was un-completed because its data changed, so
//   the tab can say so (cleared on re-completing or dismissing).
// - publishedScore: the section's score as of its last Save Evidence. The
//   sidebar badge, header pill and Summary total read this, not the live
//   score, so the record total only moves when a curator saves
//   (VAS:200-241). The one computed value kept in state, on purpose.
//
// Marking complete, reopening and publishing are audit-logged by the audit
// slice from these same actions.
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { recordOpened, auditStamp, variantTypeSwitchConfirmed, type AuditStamp } from "../actions";
import { SECTION_KEYS, type SectionKey } from "../sections";

export interface PublishedScore {
  code: string;
  value: number;
  // Population only: POP_FRQ classified the variant alone (Figure 1's
  // >=15x DAFT "No" branch), so the record total is Population's alone.
  classifiesAlone?: boolean;
}

export interface SectionStatus {
  savedSnapshot: string | null;
  scoringActive: boolean;
  complete: boolean;
  autoReopened: boolean;
  publishedScore: PublishedScore | null;
}

export type StatusState = Record<SectionKey, SectionStatus>;

// The sections with a Start Scoring button.
export type StartScoringSection = Extract<SectionKey, "population" | "predicted-effect">;

// label is the section name the audit entry shows; codes the evidence codes
// it names (optional).
export interface SectionEvent {
  section: SectionKey;
  label: string;
  codes?: string;
}

export interface PublishSectionScorePayload extends SectionEvent {
  // The section's live score at the moment of saving; null when it has no
  // single score yet (for example missense's dual pathway).
  score: PublishedScore | null;
}

function freshStatus(): StatusState {
  const entries = SECTION_KEYS.map(
    (key): [SectionKey, SectionStatus] => [key, { savedSnapshot: null, scoringActive: false, complete: false, autoReopened: false, publishedScore: null }],
  );
  return Object.fromEntries(entries) as StatusState;
}

const withStamp = <P,>(payload: P) => ({ payload, meta: auditStamp() });

const statusSlice = createSlice({
  name: "status",
  initialState: freshStatus(),
  reducers: {
    // Save Evidence takes a snapshot; resets (Start Scoring, a variant-type
    // switch) clear it with null. Tabs use useSectionEvidence
    // (store/sectionStatus.ts) rather than dispatching this directly.
    setSavedSnapshot(state, action: PayloadAction<{ section: SectionKey; snapshot: string | null }>) {
      state[action.payload.section].savedSnapshot = action.payload.snapshot;
    },
    // Start Scoring opens a fresh draft, so an earlier save no longer
    // applies. Predicted Effect's draft also feeds Functional and
    // Informative, so their saves are cleared too
    // (PredictedEffectSection.jsx:184). Not audit-logged here: Population
    // logs "Started Population Observations scoring" itself, Predicted
    // Effect logs nothing.
    startScoring(state, action: PayloadAction<StartScoringSection>) {
      const section = action.payload;
      state[section].scoringActive = true;
      state[section].savedSnapshot = null;
      if (section === "predicted-effect") {
        state.functional.savedSnapshot = null;
        state["informative-variants"].savedSnapshot = null;
      }
    },
    markComplete: {
      reducer(state, action: PayloadAction<SectionEvent, string, AuditStamp>) {
        const section = state[action.payload.section];
        section.complete = true;
        section.autoReopened = false;
      },
      prepare: (payload: SectionEvent) => withStamp(payload),
    },
    unmarkComplete: {
      reducer(state, action: PayloadAction<SectionEvent, string, AuditStamp>) {
        state[action.payload.section].complete = false;
      },
      prepare: (payload: SectionEvent) => withStamp(payload),
    },
    // Dispatched by useAutoUnmarkOnChange (through autoReopenIfComplete)
    // when a completed section's data changes.
    autoReopen: {
      reducer(state, action: PayloadAction<Omit<SectionEvent, "codes">, string, AuditStamp>) {
        const section = state[action.payload.section];
        section.complete = false;
        section.autoReopened = true;
      },
      prepare: (payload: Omit<SectionEvent, "codes">) => withStamp(payload),
    },
    publishSectionScore: {
      reducer(state, action: PayloadAction<PublishSectionScorePayload, string, AuditStamp>) {
        state[action.payload.section].publishedScore = action.payload.score;
      },
      prepare: (payload: PublishSectionScorePayload) => withStamp(payload),
    },
    dismissAutoReopened(state, action: PayloadAction<SectionKey>) {
      state[action.payload].autoReopened = false;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(recordOpened, () => freshStatus())
      // A confirmed variant-type switch clears the shared Predicted Effect
      // draft, so none of the three sections' saves applies any more
      // (PredictedEffectSection.jsx:247-249).
      .addCase(variantTypeSwitchConfirmed, (state) => {
        state["predicted-effect"].savedSnapshot = null;
        state.functional.savedSnapshot = null;
        state["informative-variants"].savedSnapshot = null;
      });
  },
  selectors: {
    selectSectionStatus: (state, section: SectionKey) => state[section],
    selectSectionComplete: (state, section: SectionKey) => state[section].complete,
    selectEverSaved: (state, section: SectionKey) => state[section].savedSnapshot !== null,
    selectScoringActive: (state, section: StartScoringSection) => state[section].scoringActive,
    selectAutoReopened: (state, section: SectionKey) => state[section].autoReopened,
    selectPublishedScore: (state, section: SectionKey) => state[section].publishedScore,
    // Gates the header classification pill: nothing shows there until a
    // curator has signed off on at least one section (VAS:1788-1796).
    selectAnySectionComplete: (state) => SECTION_KEYS.some((key) => state[key].complete),
    selectStatus: (state) => state,
  },
});

export const {
  setSavedSnapshot,
  startScoring,
  markComplete,
  unmarkComplete,
  autoReopen,
  publishSectionScore,
  dismissAutoReopened,
} = statusSlice.actions;

export const {
  selectSectionStatus,
  selectSectionComplete,
  selectEverSaved,
  selectScoringActive,
  selectAutoReopened,
  selectPublishedScore,
  selectAnySectionComplete,
  selectStatus,
} = statusSlice.selectors;

export default statusSlice;
