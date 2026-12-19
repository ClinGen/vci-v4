// Opening a classification record for a variant the Allele Registry
// resolved: every slice resets (recordOpened), then the external data the
// prototype fetches as soon as the variant is known starts loading
// (prototype VAS:458-467). Open records with this, not with recordOpened
// alone. Each source joins here as its tab moves into the store.
import type { ResolvedVariant } from "../lib/variantResolver";
import { recordOpened } from "./actions";
import { fetchClinvarOnceKnown } from "./generalInformation";
import type { AppThunk } from "./index";
import { fetchGnomadForRecord } from "./population";
import { fetchPredictedEffectDataForRecord } from "./predictedEffect";

export function openRecord(resolved: ResolvedVariant): AppThunk {
  return (dispatch) => {
    dispatch(recordOpened(resolved));
    dispatch(fetchGnomadForRecord());
    // Ensembl VEP transcripts, Linked Data Hub predictors and the ClinVar
    // same-codon search (VAS:502-506, 734-738, 698-702).
    dispatch(fetchPredictedEffectDataForRecord());
    // ClinVar, once a Variation ID is known (VAS:541-545): from the Allele
    // Registry, or from the Linked Data Hub's backfill, which the lookups
    // above have answered by now.
    dispatch(fetchClinvarOnceKnown());
  };
}
