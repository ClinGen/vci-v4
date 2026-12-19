// Population Observations' gnomAD lookup (prototype VAS:390-467).
//
// The prototype queries gnomAD as soon as the opened variant's GRCh38
// coordinates give a gnomAD id (openRecord dispatches fetchGnomadForRecord),
// and again from the gnomAD row's Requery button (fetchGnomad).
//
// Until Phase 2 wires our API, the "query" answers from lib/demoData.ts:
// the demo variant gets its real gnomAD v4 record, any other variant an
// error saying live data isn't connected. Either way the outcome goes
// through the actions a live query will dispatch (slices/population.ts),
// so what a result fills in, and which curator edits it leaves alone,
// already works as it will with live data. Wiring live data replaces the
// body of fetchGnomad with a call to fetchGnomadVariant
// (lib/gnomadClient.ts), dispatching gnomadFetchNotFound for a
// GnomadFetchError whose isNotFound is true.
import { DEMO_GNOMAD_VARIANT, DEMO_RESOLVED_VARIANT } from "../lib/demoData";
import { genomicHgvsToGnomadId } from "../lib/gnomadClient";
import type { AppThunk } from "./index";
import { selectDisplayVariant } from "./selectors/variant";
import { gnomadFetchFailed, gnomadFetchStarted, gnomadFetchSucceeded } from "./slices/population";

export const GNOMAD_NOT_CONNECTED =
  `Live gnomAD data isn't connected yet: only the demo variant (${DEMO_RESOLVED_VARIANT.caid}) has gnomAD data until the app queries gnomAD through our API.`;

export function fetchGnomad(variantId: string): AppThunk {
  return (dispatch) => {
    dispatch(gnomadFetchStarted(variantId));
    if (variantId === DEMO_GNOMAD_VARIANT.variantId) {
      dispatch(gnomadFetchSucceeded({ result: DEMO_GNOMAD_VARIANT, fetchedAt: Date.now() }));
    } else {
      dispatch(gnomadFetchFailed(GNOMAD_NOT_CONNECTED));
    }
  };
}

// Nothing to query when the variant has no GRCh38 coordinates gnomAD's id
// format can express (genomicHgvsToGnomadId handles substitutions only).
export function fetchGnomadForRecord(): AppThunk {
  return (dispatch, getState) => {
    const variantId = genomicHgvsToGnomadId(selectDisplayVariant(getState()).genomic38);
    if (variantId) dispatch(fetchGnomad(variantId));
  };
}
