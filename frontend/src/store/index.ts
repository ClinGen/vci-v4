// The Redux store for the curation screen.
//
// Conventions for adding to it:
// - One slice per area in store/slices/<name>.ts, added to combineSlices
//   below. Slices hold inputs only, shaped after lib/curationDocument.ts;
//   scores are computed from lib/scoring.ts in selectors or components.
// - Selectors that combine slices go in store/selectors/ (variant: display
//   identifiers and header title; classification: record total and header
//   pill; navigation: sidebar status per section; clinical: Clinical and
//   Locus scores; population: Population scores and POP_FRQ's effect on
//   other codes; predictedEffect: Predicted Effect, Functional and
//   Informative scores; forcedNA: codes Not Applicable because of other
//   evidence; clinvar: ClinVar summary, submissions and their tallies;
//   summary: every code's score and comment for the Summary table;
//   auditTrail: the codes and sources an internal note can tag;
//   literature: the Literature tab's source cards, search context and
//   candidate papers).
// - Every slice resets on recordOpened (store/actions.ts); the one
//   exception is the literature slice's reference-publication list, which
//   stands in for a VCI-wide list. Open a record with openRecord
//   (store/openRecord.ts), which also starts the external data loads the
//   prototype runs on open.
// - User actions the prototype audit-logs dispatch logAudit (slices/audit.ts).
// - Section save/complete state lives in slices/status.ts; tabs use the hooks
//   in store/sectionStatus.ts.
// - Multi-step actions (thunks) for one workflow get their own file in
//   store/, like store/modeOfInheritance.ts.
// - Actions more than one slice responds to go in store/actions.ts.
// - Example data comes from lib/demoData.ts (and the Literature tab's
//   demo sources from lib/demoLiteratureEntries.ts), never from components.
import { combineSlices, configureStore, type ThunkAction, type UnknownAction } from "@reduxjs/toolkit";
import { DEMO_RESOLVED_VARIANT } from "../lib/demoData";
import { openRecord } from "./openRecord";
import auditSlice from "./slices/audit";
import clinicalSlice from "./slices/clinical";
import clinvarSlice from "./slices/clinvar";
import literatureSlice from "./slices/literature";
import populationSlice from "./slices/population";
import predictedEffectSlice from "./slices/predictedEffect";
import recordSlice from "./slices/record";
import statusSlice from "./slices/status";
import summarySlice from "./slices/summary";
import uiSlice from "./slices/ui";

const rootReducer = combineSlices(
  recordSlice,
  statusSlice,
  auditSlice,
  uiSlice,
  populationSlice,
  clinicalSlice,
  predictedEffectSlice,
  summarySlice,
  clinvarSlice,
  literatureSlice,
);

export type RootState = ReturnType<typeof rootReducer>;

export function makeStore(preloadedState?: Partial<RootState>) {
  return configureStore({ reducer: rootReducer, preloadedState });
}

export type AppStore = ReturnType<typeof makeStore>;
export type AppDispatch = AppStore["dispatch"];
export type AppThunk<Result = void> = ThunkAction<Result, RootState, unknown, UnknownAction>;

export const store = makeStore();

// Until the variant search screen hands over the variant it resolved, the
// curation screen opens the demo variant.
store.dispatch(openRecord(DEMO_RESOLVED_VARIANT));
