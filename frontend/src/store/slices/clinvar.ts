// This session's ClinVar lookup for the open variant: its summary (the
// Overall ClinVar Interpretation card) and its germline submissions (the
// Germline Interpretations table), both on General Information
// (prototype VAS:514-548). Population shows the classification as a hint
// and the Literature tab reads the submissions' cited PMIDs, through
// store/selectors/clinvar.ts.
//
// Not part of the curation document: like the other external lookups, it
// is shown and refetched, not saved. The lookup itself runs in
// store/generalInformation.ts.
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { ClinVarGermlineSubmission, ClinVarSummary } from "../../lib/clinvarClient";
import { auditStamp, recordOpened, type AuditStamp } from "../actions";
import type { ExternalLookup } from "./predictedEffect";

// One ClinVar record, fetched in two calls (fetchClinVarSummary and
// fetchClinVarGermlineSubmissions in lib/clinvarClient.ts).
export interface ClinvarRecord {
  summary: ClinVarSummary;
  submissions: ClinVarGermlineSubmission[];
}

export type ClinvarState = ExternalLookup<ClinvarRecord>;

export interface ClinvarFetchSucceededPayload {
  result: ClinvarRecord;
  fetchedAt: number;
  // The Variation ID queried, for the audit entry.
  variationId: string;
}

const initialState: ClinvarState = { status: "idle", data: null, error: "", fetchedAt: null };

const clinvarSlice = createSlice({
  name: "clinvar",
  initialState,
  reducers: {
    clinvarFetchStarted(state) {
      state.status = "loading";
      state.error = "";
    },
    // Audit-logged as "ClinVar data fetched via NCBI E-utilities".
    clinvarFetchSucceeded: {
      reducer(_state, action: PayloadAction<ClinvarFetchSucceededPayload, string, AuditStamp>) {
        const { result, fetchedAt } = action.payload;
        return { status: "success", data: result, error: "", fetchedAt };
      },
      prepare: (payload: ClinvarFetchSucceededPayload) => ({ payload, meta: auditStamp() }),
    },
    // Keeps the last successful result, like the other lookups.
    clinvarFetchFailed(state, action: PayloadAction<string>) {
      state.status = "error";
      state.error = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder.addCase(recordOpened, () => initialState);
  },
  selectors: {
    selectClinvar: (state) => state,
  },
});

export const { clinvarFetchStarted, clinvarFetchSucceeded, clinvarFetchFailed } = clinvarSlice.actions;
export const { selectClinvar } = clinvarSlice.selectors;

export default clinvarSlice;
