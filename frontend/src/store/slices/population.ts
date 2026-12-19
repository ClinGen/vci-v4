// Population Observations inputs: the curation document's population
// section (lib/curationDocument.ts: popFrq, popHmz, gnomadFetch,
// curatorEdited), plus this session's gnomAD lookup, which the tab shows
// and which fills some of those inputs (prototype VAS:390-467, 740-810).
//
// Scores are derived in store/selectors/population.ts. Whether Start
// Scoring was clicked, and the saved snapshot, live in the status slice.
//
// Curator edits are sticky: the actions a curator's input dispatches
// record which fields they set by hand (curatorEdited), and a gnomAD
// result never overwrites those (CURATOR_EDITABLE, mergeQcFlags).
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import {
  CURATOR_EDITABLE,
  emptyPopulationSlice,
  gnomadFetchRecord,
  mergeQcFlags,
  populationDirtyKey,
  qcFlagEditKey,
  type OtherSourcePlpAnswer,
  type PopFrqInput,
  type PopHmzInput,
  type PopulationSlice,
} from "../../lib/curationDocument";
import { AUTO_DETECTABLE_QC_FLAGS, gnomadDatasetLabel, type GnomadVariantData } from "../../lib/gnomadClient";
import { recordOpened, auditStamp, type AuditStamp } from "../actions";

export type GnomadStatus = "idle" | "loading" | "error" | "not-found" | "success";

// The session's gnomAD lookup. Not part of the document: the document keeps
// gnomadFetch, the subset of the result its scores derive from.
export interface GnomadLookup {
  // The "chrom-pos-ref-alt" id queried ("" until a query starts).
  variantId: string;
  status: GnomadStatus;
  // The latest successful result. Kept through a failed requery, cleared
  // by a not-found answer.
  data: GnomadVariantData | null;
  error: string;
  // When data was fetched (ms), shown as "Last queried".
  fetchedAt: number | null;
}

export interface PopulationState extends PopulationSlice {
  gnomad: GnomadLookup;
}

function freshPopulation(): PopulationState {
  return {
    ...emptyPopulationSlice(),
    gnomad: { variantId: "", status: "idle", data: null, error: "", fetchedAt: null },
  };
}

// The inputs set straight from a text, number or select control. Every one
// is a string, as the control holds it.
export type PopFrqTextField = Exclude<keyof PopFrqInput, "qcFlags" | "scoringMode" | "otherSourcePlp">;
export type PopHmzTextField = Exclude<keyof PopHmzInput, "scoringMode">;

const CURATOR_EDITABLE_KEYS: readonly string[] = Object.values(CURATOR_EDITABLE);

function isEdited(state: PopulationState, key: string): boolean {
  return state.curatorEdited.includes(key);
}

// Kept sorted, so the document's list is the same whatever order the
// edits came in.
function markEdited(state: PopulationState, key: string) {
  if (isEdited(state, key)) return;
  state.curatorEdited.push(key);
  state.curatorEdited.sort();
}

// The rationale box's starting text when a code leaves Automatic: the QC
// flags that usually prompt the override, so they write the first line of
// its justification (PopulationObservationsSection.jsx:258-263). Only
// ever fills an empty box.
export function rationaleSeed(flags: readonly string[]): string {
  return flags.length ? `Data quality flags: ${flags.join(", ")}. ` : "";
}

const withStamp = <P,>(payload: P) => ({ payload, meta: auditStamp() });

export interface GnomadFetchSucceededPayload {
  result: GnomadVariantData;
  fetchedAt: number;
}

const populationSlice = createSlice({
  name: "population",
  initialState: freshPopulation(),
  reducers: {
    // A curator's edit to a POP_FRQ input. FAF and rationale are recorded
    // as curator-edited, so a later gnomAD result leaves them alone.
    setPopFrqField(state, action: PayloadAction<{ field: PopFrqTextField; value: string }>) {
      const { field, value } = action.payload;
      state.popFrq[field] = value;
      const key = `popFrq.${field}`;
      if (CURATOR_EDITABLE_KEYS.includes(key)) markEdited(state, key);
    },
    // Homozygote and hemizygote counts are recorded as curator-edited.
    setPopHmzField(state, action: PayloadAction<{ field: PopHmzTextField; value: string }>) {
      const { field, value } = action.payload;
      state.popHmz[field] = value;
      const key = `popHmz.${field}`;
      if (CURATOR_EDITABLE_KEYS.includes(key)) markEdited(state, key);
    },
    // Leaving Automatic seeds an empty rationale from the QC flags. Both
    // the mode and the rationale count as the curator's from then on, so a
    // not-found gnomAD answer won't switch the mode or write its own
    // rationale (PopulationObservationsSection.jsx:543-546, VAS:1980-1988).
    setPopFrqScoringMode(state, action: PayloadAction<string>) {
      const mode = action.payload;
      if (mode !== "auto" && !state.popFrq.rationale.trim()) {
        state.popFrq.rationale = rationaleSeed(state.popFrq.qcFlags);
        markEdited(state, CURATOR_EDITABLE.rationale);
      }
      state.popFrq.scoringMode = mode;
      markEdited(state, CURATOR_EDITABLE.scoringMode);
    },
    // Same seeding for POP_HMZ, from the flags set under POP_FRQ. No fetch
    // writes POP_HMZ's mode or rationale, so nothing is recorded.
    setPopHmzScoringMode(state, action: PayloadAction<string>) {
      const mode = action.payload;
      if (mode !== "auto" && !state.popHmz.rationale.trim()) {
        state.popHmz.rationale = rationaleSeed(state.popFrq.qcFlags);
      }
      state.popHmz.scoringMode = mode;
    },
    // The QC flag picker's new selection. Each flag the curator ticked or
    // unticked is recorded on its own (VAS:113-121), so unticking segdup
    // keeps segdup off without freezing lcr.
    setQcFlags(state, action: PayloadAction<string[]>) {
      const before = state.popFrq.qcFlags;
      const next = action.payload;
      for (const flag of new Set([...before, ...next])) {
        if (before.includes(flag) !== next.includes(flag)) markEdited(state, qcFlagEditKey(flag));
      }
      state.popFrq.qcFlags = next;
    },
    // The answer to Figure 1's >=15x DAFT question. Audit-logged as
    // "POP_FRQ −6.0 decision" by the audit slice.
    setPopFrqOtherSourcePlp: {
      reducer(state, action: PayloadAction<Exclude<OtherSourcePlpAnswer, "">, string, AuditStamp>) {
        state.popFrq.otherSourcePlp = action.payload;
      },
      prepare: (answer: Exclude<OtherSourcePlpAnswer, "">) => withStamp(answer),
    },

    gnomadFetchStarted(state, action: PayloadAction<string>) {
      state.gnomad.variantId = action.payload;
      state.gnomad.status = "loading";
      state.gnomad.error = "";
    },
    // Fills FAF, the homozygote and hemizygote counts and the detectable
    // QC flags, except where the curator has set them by hand. A refetch
    // replaces the flags gnomAD can confirm (it's the curator asking what
    // gnomAD says now) but keeps flags only the curator can set
    // (VAS:400-432). Audit-logged as "gnomAD data fetched".
    gnomadFetchSucceeded: {
      reducer(state, action: PayloadAction<GnomadFetchSucceededPayload, string, AuditStamp>) {
        const { result, fetchedAt } = action.payload;
        state.gnomad.status = "success";
        state.gnomad.data = result;
        state.gnomad.error = "";
        state.gnomad.fetchedAt = fetchedAt;
        state.gnomadFetch = gnomadFetchRecord(result, fetchedAt);
        // grpmaxFaf is null when gnomAD computed no FAF (allele count too
        // low for a 95% CI). The field stays blank, so POP_FRQ doesn't
        // score from a frequency that doesn't exist.
        if (!isEdited(state, CURATOR_EDITABLE.vbcFaf)) state.popFrq.vbcFaf = result.grpmaxFaf ?? "";
        if (!isEdited(state, CURATOR_EDITABLE.homozygoteCount)) state.popHmz.homozygoteCount = String(result.totalHom);
        if (!isEdited(state, CURATOR_EDITABLE.hemizygoteCount)) state.popHmz.hemizygoteCount = String(result.totalHemi);
        state.popFrq.qcFlags = mergeQcFlags({
          current: state.popFrq.qcFlags,
          fresh: result.autoQcFlags,
          autoDetectable: AUTO_DETECTABLE_QC_FLAGS,
          isEdited: (key) => isEdited(state, key),
        });
      },
      prepare: (payload: GnomadFetchSucceededPayload) => withStamp(payload),
    },
    // gnomAD answered that it has never seen the variant. That's evidence
    // (there is definitely no FAF), so POP_FRQ switches to "No FAF
    // available" with its own rationale, and everything an earlier result
    // filled in is cleared, all unless the curator set it (VAS:433-456).
    // Audit-logged as "gnomAD queried — variant not found".
    gnomadFetchNotFound: {
      // The variant id in the payload is for the audit entry.
      reducer(state) {
        state.gnomad.status = "not-found";
        state.gnomad.data = null;
        state.gnomad.error = "";
        state.gnomadFetch = null;
        if (!isEdited(state, CURATOR_EDITABLE.vbcFaf)) state.popFrq.vbcFaf = "";
        if (!isEdited(state, CURATOR_EDITABLE.homozygoteCount)) state.popHmz.homozygoteCount = "";
        if (!isEdited(state, CURATOR_EDITABLE.hemizygoteCount)) state.popHmz.hemizygoteCount = "";
        state.popFrq.qcFlags = state.popFrq.qcFlags.filter((flag) => isEdited(state, qcFlagEditKey(flag)));
        if (!isEdited(state, CURATOR_EDITABLE.scoringMode)) state.popFrq.scoringMode = "no_faf";
        // Every non-automatic mode needs a rationale; without one, a mode
        // the app chose would leave POP_FRQ Not Evaluated. Only fills an
        // empty box.
        if (!isEdited(state, CURATOR_EDITABLE.rationale) && !state.popFrq.rationale.trim()) {
          state.popFrq.rationale = `Variant not found in ${gnomadDatasetLabel("gnomad_r4")}.`;
        }
      },
      prepare: (payload: { variantId: string }) => withStamp(payload),
    },
    // The lookup itself failed: says nothing about the variant, so no
    // input changes and the previous result stays.
    gnomadFetchFailed(state, action: PayloadAction<string>) {
      state.gnomad.status = "error";
      state.gnomad.error = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder.addCase(recordOpened, () => freshPopulation());
  },
  selectors: {
    selectPopulation: (state) => state,
    selectPopFrq: (state) => state.popFrq,
    selectPopHmz: (state) => state.popHmz,
    selectGnomadLookup: (state) => state.gnomad,
    // What Save Evidence snapshots and compares: the curator's inputs, not
    // fetched data or bookkeeping (see populationDirtyKey).
    selectPopulationDirtyKey: (state) => populationDirtyKey(state),
  },
});

export const {
  setPopFrqField,
  setPopHmzField,
  setPopFrqScoringMode,
  setPopHmzScoringMode,
  setQcFlags,
  setPopFrqOtherSourcePlp,
  gnomadFetchStarted,
  gnomadFetchSucceeded,
  gnomadFetchNotFound,
  gnomadFetchFailed,
} = populationSlice.actions;

export const { selectPopulation, selectPopFrq, selectPopHmz, selectGnomadLookup, selectPopulationDirtyKey } = populationSlice.selectors;

export default populationSlice;
