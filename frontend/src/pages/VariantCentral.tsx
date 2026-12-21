import VariantInfo from "../components/variant-info/VariantInfo";
import CurationInfo from "../components/curation-info/CurationInfo";
import TabContent from "../components/tabs/TabContent";
import { Navigate } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { selectResolvedVariant } from "../store/slices/record";
import { selectEvidenceFormShowing, selectSidebarCollapsed, setActiveTab, setSidebarCollapsed } from "../store/slices/ui";
import { selectHeaderTitle } from "../store/selectors/variant";
import { formatRecordTotal, selectHeaderPill } from "../store/selectors/classification";
import { CLINICAL_SECTION_LABEL, selectClinicalAutoUnmarkDeps } from "../store/selectors/clinical";
import { selectPopulationAutoUnmarkDeps } from "../store/selectors/population";
import { selectPeDraftAutoUnmarkDeps, selectPredictedEffectAutoUnmarkDeps } from "../store/selectors/predictedEffect";
import { useAutoUnmarkOnChange } from "../store/sectionStatus";
import { CLASSIFICATION_TONES } from "../lib/scoring";
import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";

const VariantCentral = () => {
  const dispatch = useAppDispatch();
  const title = useAppSelector(selectHeaderTitle);
  const pill = useAppSelector(selectHeaderPill);
  const sidebarCollapsed = useAppSelector(selectSidebarCollapsed);
  const evidenceFormShowing = useAppSelector(selectEvidenceFormShowing);
  const pillTone = pill.classification ? CLASSIFICATION_TONES[pill.classification] : null;

  // A completed section reopens on its own when its data changes. Called
  // here, not in the tabs, because tabs unmount when you leave them.
  const populationDeps = useAppSelector(selectPopulationAutoUnmarkDeps);
  useAutoUnmarkOnChange("population", "Population Observations", populationDeps);
  const clinicalDeps = useAppSelector(selectClinicalAutoUnmarkDeps);
  useAutoUnmarkOnChange("clinical", CLINICAL_SECTION_LABEL, clinicalDeps);
  const predictedEffectDeps = useAppSelector(selectPredictedEffectAutoUnmarkDeps);
  useAutoUnmarkOnChange("predicted-effect", "Predicted Effect", predictedEffectDeps);
  // Functional Data and Informative Variants share Predicted Effect's
  // draft, so any change to it reopens both (VAS:2258-2259).
  const peDraftDeps = useAppSelector(selectPeDraftAutoUnmarkDeps);
  useAutoUnmarkOnChange("functional", "Functional Data", peDraftDeps);
  useAutoUnmarkOnChange("informative-variants", "Informative Variants", peDraftDeps);

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col bg-gray-50">
      <div className="bg-red-50 border-b border-red-200 px-5 py-3 flex items-center flex-none z-30">
        <div className="flex-1 flex items-center gap-3 min-w-0">
          <h1 className="font-serif text-lg font-bold text-gray-900 truncate">{title}</h1>
        </div>
        <span className="flex-none inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
          <AlertTriangle className="h-3.5 w-3.5 flex-none" /> This is a prototype - not for curation work
        </span>
        <div className="flex-1 flex items-center justify-end gap-3">
          <button
            onClick={() => dispatch(setActiveTab("summary"))}
            className={`flex items-center gap-2 rounded-full pl-3 pr-4 py-1.5 text-xs font-medium transition-opacity hover:opacity-90 ${
              pillTone ? pillTone.bg : "bg-gray-100"
            } ${pillTone ? pillTone.text : "text-gray-500"}`}
            title="Go to Classification Summary"
          >
            <span className="font-serif font-semibold">{pill.classification || "Not yet determined"}</span>
            <span className="font-mono opacity-80">{pill.anyScored ? formatRecordTotal(pill.total) : "—"}</span>
          </button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        <div
          className={`bg-white border-r border-gray-200 overflow-y-auto flex-none transition-[width] duration-200 ${
            sidebarCollapsed ? "w-12" : "w-96"
          }`}
        >
          {sidebarCollapsed ? (
            <button
              type="button"
              onClick={() => dispatch(setSidebarCollapsed(false))}
              title="Show Variant and Curation Information"
              aria-label="Show Variant and Curation Information"
              className="w-full py-3 flex justify-center text-gray-500 hover:text-gray-900 hover:bg-gray-50"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <>
              {/* Only while a Clinical form is open: everywhere else the
                  sidebar is the navigation and shouldn't be hideable. */}
              {evidenceFormShowing && (
                <div className="flex justify-end px-2 pt-2">
                  <button
                    type="button"
                    onClick={() => dispatch(setSidebarCollapsed(true))}
                    title="Hide while editing"
                    aria-label="Hide sidebar while editing"
                    className="p-1 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                </div>
              )}
              <div className="p-4 border-b border-gray-200">
                <VariantInfo />
              </div>
              <div className="p-4">
                <CurationInfo />
              </div>
            </>
          )}
        </div>

        <div className="flex-1 overflow-y-auto py-5 px-8">
          <TabContent />
        </div>
      </div>
    </div>
  );
}

// The variant search opens the record (openRecord) before coming here.
// Without one (a reload or a typed URL), go back to the search: nothing is
// saved yet, so there's no record to reopen.
const VariantCentralRoute = () => {
  const resolvedVariant = useAppSelector(selectResolvedVariant);
  return resolvedVariant ? <VariantCentral /> : <Navigate to="/variant" replace />;
};

export default VariantCentralRoute;
