// The Summary tab's inputs: the curator's summary statement and whether
// it's saved (the curation document's summary section,
// lib/curationDocument.ts). Saving locks the text until Edit
// (SummarySection.jsx:206-235).
//
// The code table, the record total and the classification are derived:
// store/selectors/summary.ts and store/selectors/classification.ts.
// Saving is audit-logged as "Summary statement saved" by the audit slice;
// Edit isn't logged, as in the prototype.
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { emptySummaryInput, type SummaryInput } from "../../lib/curationDocument";
import { auditStamp, recordOpened } from "../actions";

const summarySlice = createSlice({
  name: "summary",
  initialState: emptySummaryInput(),
  reducers: {
    setSummaryStatement(state, action: PayloadAction<string>) {
      state.statement = action.payload;
    },
    // The action carries only its audit stamp.
    summaryStatementSaved: {
      reducer(state) {
        state.statementSaved = true;
      },
      prepare: () => ({ payload: undefined, meta: auditStamp() }),
    },
    editSummaryStatement(state) {
      state.statementSaved = false;
    },
  },
  extraReducers: (builder) => {
    builder.addCase(recordOpened, () => emptySummaryInput());
  },
  selectors: {
    selectSummaryStatement: (state: SummaryInput) => state.statement,
    selectSummaryStatementSaved: (state: SummaryInput) => state.statementSaved,
  },
});

export const { setSummaryStatement, summaryStatementSaved, editSummaryStatement } = summarySlice.actions;
export const { selectSummaryStatement, selectSummaryStatementSaved } = summarySlice.selectors;

export default summarySlice;
