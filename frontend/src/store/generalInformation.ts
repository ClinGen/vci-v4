// General Information's lookups: ClinVar (prototype VAS:514-548) and the
// Allele Registry requery (VAS:299-313). The tab's other two sources,
// Ensembl VEP and the Linked Data Hub, are Predicted Effect's lookups
// (store/predictedEffect.ts).
//
// The prototype fetches ClinVar as soon as a ClinVar Variation ID is known:
// from the Allele Registry when the record opens (openRecord), or from the
// Linked Data Hub's backfill once that answers (fetchLdhPredictors). The
// ClinVar row's Requery and the Allele Registry row's Requery run them
// again.
//
// Until Phase 2 wires our API they answer from lib/demoData.ts: the demo
// variant gets its ClinVar summary and submissions and its Allele Registry
// record, any other variant an error saying live data isn't connected. The
// outcome goes through the actions a live lookup will dispatch. Wiring live
// data replaces the demo branch with calls to fetchClinVarSummary and
// fetchClinVarGermlineSubmissions (lib/clinvarClient.ts), or with the
// variant search's Allele Registry lookup through our API, dispatching the
// failure action with the error's message.
import { DEMO_CLINVAR_SUBMISSIONS, DEMO_CLINVAR_SUMMARY, DEMO_RESOLVED_VARIANT } from "../lib/demoData";
import type { AppThunk } from "./index";
import { selectDisplayVariant } from "./selectors/variant";
import { clinvarFetchFailed, clinvarFetchStarted, clinvarFetchSucceeded } from "./slices/clinvar";
import { alleleRegistryRequeryFailed, alleleRegistryRequeryStarted, variantResolved } from "./slices/record";

export const CLINVAR_NOT_CONNECTED =
  `Live ClinVar data isn't connected yet: only the demo variant (ClinVar ${DEMO_RESOLVED_VARIANT.clinvarId}) has ClinVar data until the app queries ClinVar through our API.`;
export const ALLELE_REGISTRY_NOT_CONNECTED =
  `Requerying the Allele Registry from here isn't connected yet: only the demo variant (${DEMO_RESOLVED_VARIANT.caid}) can be requeried until this screen queries the Registry through our API.`;

export function fetchClinvar(): AppThunk {
  return (dispatch, getState) => {
    const { clinvarId } = selectDisplayVariant(getState());
    dispatch(clinvarFetchStarted());
    // The client's own message for a missing ID.
    if (!clinvarId) {
      dispatch(clinvarFetchFailed("No ClinVar Variation ID to look up."));
      return;
    }
    if (clinvarId === DEMO_CLINVAR_SUMMARY.variationId) {
      dispatch(
        clinvarFetchSucceeded({
          result: { summary: DEMO_CLINVAR_SUMMARY, submissions: DEMO_CLINVAR_SUBMISSIONS },
          fetchedAt: Date.now(),
          variationId: clinvarId,
        }),
      );
    } else {
      dispatch(clinvarFetchFailed(CLINVAR_NOT_CONNECTED));
    }
  };
}

// Fetches once a Variation ID is known, if ClinVar hasn't been queried yet
// for this record.
export function fetchClinvarOnceKnown(): AppThunk {
  return (dispatch, getState) => {
    const state = getState();
    if (state.clinvar.status === "idle" && selectDisplayVariant(state).clinvarId) dispatch(fetchClinvar());
  };
}

// The Allele Registry row's Requery: the same CAID again (the record's
// variant never changes).
export function requeryAlleleRegistry(): AppThunk {
  return (dispatch, getState) => {
    const caid = getState().record.resolvedVariant?.caid || "";
    dispatch(alleleRegistryRequeryStarted());
    if (!caid) {
      dispatch(alleleRegistryRequeryFailed("No CAID to look up."));
      return;
    }
    if (caid === DEMO_RESOLVED_VARIANT.caid) {
      dispatch(variantResolved({ resolved: DEMO_RESOLVED_VARIANT, fetchedAt: Date.now() }));
    } else {
      dispatch(alleleRegistryRequeryFailed(ALLELE_REGISTRY_NOT_CONNECTED));
    }
  };
}
