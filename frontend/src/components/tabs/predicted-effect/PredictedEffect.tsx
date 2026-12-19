// Predicted Effect (prototype sections/PredictedEffectSection.jsx). Inputs
// live in the predictedEffect slice (one draft shared with Functional Data
// and Informative Variants) and the record's exon answer; every score
// comes from store/selectors/predictedEffect.ts, which composes
// lib/scoring.ts. So the tab keeps its state across tab switches.
//
// Parts: VariantTypeField (type, Ensembl VEP suggestion, switch
// confirmation), NonsenseSpliceScoring, MissenseDualPathway, and
// PredictedEffectEvidence (transcripts, predictors, data sources).
import { Card, CardHeader, CardTitle, CardContent } from "../../ui/Card";
import { Button } from "../../ui/Button";
import { CSpecGuidanceBanner } from "../../ui/CSpecGuidance";
import { LockedNotice } from "../../ui/LockedNotice";
import { SaveEvidenceAndComplete } from "../../ui/MarkComplete";
import { GUIDANCE_DOC_LINKS, PE_VARIANT_TYPE_LABEL } from "../../../lib/referenceData";
import { useAppDispatch, useAppSelector } from "../../../store/hooks";
import { startPredictedEffectScoring } from "../../../store/predictedEffect";
import { useSectionEvidence } from "../../../store/sectionStatus";
import {
  selectIsPredictedEffectScoringActive,
  selectPeSectionScores,
  selectPredictedEffectScores,
  selectPredictedEffectSnapshot,
} from "../../../store/selectors/predictedEffect";
import { selectInheritanceSet } from "../../../store/slices/record";
import { markComplete, publishSectionScore, selectSectionComplete, unmarkComplete } from "../../../store/slices/status";
import { setActiveTab } from "../../../store/slices/ui";
import { MissenseDualPathway } from "./MissenseDualPathway";
import { NonsenseSpliceScoring } from "./NonsenseSpliceScoring";
import { PredictedEffectEvidence } from "./PredictedEffectEvidence";
import { VariantTypeField } from "./VariantTypeField";
import { usePeDraft } from "./usePeDraft";

const PredictedEffect = () => {
  const dispatch = useAppDispatch();
  const inheritanceSet = useAppSelector(selectInheritanceSet);
  const scoringActive = useAppSelector(selectIsPredictedEffectScoringActive);
  const complete = useAppSelector((state) => selectSectionComplete(state, "predicted-effect"));
  const { draft, setField } = usePeDraft();
  const { peInitialCode } = useAppSelector(selectPredictedEffectScores);
  const sectionScores = useAppSelector(selectPeSectionScores);
  // Saved while the inputs match the last Save Evidence (the exon answer
  // counts only while it changes a Predicted Effect score).
  const { evidenceSaved, setEvidenceSaved } = useSectionEvidence("predicted-effect", selectPredictedEffectSnapshot);

  const variantType = draft.variantType;
  const sectionEvent = {
    section: "predicted-effect",
    label: `Predicted Effect (${PE_VARIANT_TYPE_LABEL[variantType]})`,
    codes: variantType === "missense" ? "MIS_PRD_, SPL_PRD_" : peInitialCode || "",
  } as const;

  // Save Evidence publishes the score the sidebar, header and Summary read.
  // Missense's dual pathway has no single Predicted Effect score, so it
  // publishes none (the audit entry says so).
  const saveEvidence = () => {
    setEvidenceSaved(true);
    dispatch(publishSectionScore({ ...sectionEvent, score: sectionScores.predictedEffect }));
  };
  const toggleComplete = (checked: boolean) => dispatch(checked ? markComplete(sectionEvent) : unmarkComplete(sectionEvent));

  return (
    <div className="space-y-4">
      <Card tone="action" className="!bg-blue-50">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Predicted Effect Scoring</CardTitle>
            <div className="flex items-center gap-3">
              {scoringActive && variantType && (
                <SaveEvidenceAndComplete
                  sectionKey="predicted-effect"
                  complete={complete}
                  completeDisabledReason="Click Save Evidence before checking Tab Completed."
                  evidenceSaved={evidenceSaved}
                  saveDisabled={draft.variantTypeAutoFilled}
                  saveDisabledReason="confirm the Variant Type filled in from Ensembl VEP (below)."
                  onSaveEvidence={saveEvidence}
                  onToggleComplete={toggleComplete}
                />
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {!inheritanceSet ? (
            <LockedNotice onGoToParameters={() => dispatch(setActiveTab("general-information"))} />
          ) : !scoringActive ? (
            // A fresh draft; clears the saves of this tab, Functional Data
            // and Informative Variants (status slice), and fills in the
            // type Ensembl VEP suggests.
            <Button onClick={() => dispatch(startPredictedEffectScoring())}>Start Scoring</Button>
          ) : (
            <div>
              {variantType && <CSpecGuidanceBanner links={GUIDANCE_DOC_LINKS.predictedEffect[variantType]} />}

              <VariantTypeField />
              <NonsenseSpliceScoring />
              <MissenseDualPathway />

              {/* One comment for whichever prediction code applies. */}
              {variantType && (
                <div className="py-4">
                  <label className="text-xs text-gray-700 block mb-1.5">Comment on Prediction (PRD)</label>
                  <textarea
                    className="w-full border border-gray-300 rounded-md p-2 text-xs"
                    rows={2}
                    placeholder="Summarize the predicted-effect assessment"
                    value={draft.prdComment}
                    onChange={(e) => setField("prdComment", e.target.value)}
                  />
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <PredictedEffectEvidence />
    </div>
  );
};

export default PredictedEffect;
