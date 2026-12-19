// Missense's dual pathway (Supplement 6, PredictedEffectSection.jsx:462-711).
// Both pathways are evaluated side by side and the higher-scoring one
// applies (ties go to the Missense Effect pathway). Their functional and
// informative evidence lives on those tabs, as for every variant type.
// Scores come from store/selectors/predictedEffect.ts (misAminoAcidTotal,
// misSpliceTotal in lib/scoring.ts).
import { AlertTriangle } from "lucide-react";
import { CriteriaChoiceList } from "../../ui/CriteriaChoiceList";
import { FieldRow } from "../../ui/Modal";
import { MolecularMechanismMatrixField } from "../../ui/MolecularMechanismMatrixField";
import { ResultBadge, ScoreBadge } from "../../ui/ScoreBadge";
import { MIS_SPLICE_PREDICTOR_OPTIONS } from "../../../lib/referenceData";
import {
  EXON_RELEVANCE_MATRIX_LABEL,
  LOF_MECHANISM_LABEL,
  MIS_PREDICTOR_THRESHOLDS,
  MIS_SPL_ASSAY_BOOST_TIERS,
  SPL_ASSESSMENT_LABEL,
  molecularMechanismFraction,
} from "../../../lib/scoring";
import { useAppDispatch, useAppSelector } from "../../../store/hooks";
import { chooseMisAaPredictor } from "../../../store/predictedEffect";
import { selectPredictedEffectScores } from "../../../store/selectors/predictedEffect";
import { selectExonPresence } from "../../../store/slices/record";
import { PeExonPresenceField, SpaDeltaLine, SpaTierOptions, SplicingAssessmentInfo } from "./fields";
import { MIS_SPL_ORANGE_LADDER } from "./ladders";
import { usePeDraft } from "./usePeDraft";

function MissenseEffectPathway() {
  const dispatch = useAppDispatch();
  const { draft, setField } = usePeDraft();
  const { misAaResult } = useAppSelector(selectPredictedEffectScores);
  const initial = misAaResult?.initial ?? null;
  const modified = misAaResult?.modified ?? null;
  return (
    <div className="border border-blue-200 rounded-md bg-white">
      <div className="flex items-center justify-between px-3 py-2 border-b border-blue-100 bg-white">
        <span className="text-xs font-semibold text-gray-800">Missense Effect</span>
        {modified !== null ? <ScoreBadge code="MIS_PRD_" value={modified} /> : <ResultBadge code="MIS_PRD_" />}
      </div>
      <div className="p-3">
        <div className="border border-blue-200 rounded-md divide-y divide-blue-100 bg-white">
          <div className="flex flex-col gap-1.5 py-1.5 px-3 border-l-2 border-blue-300">
            <label className="text-xs font-medium text-gray-700">In silico predictor</label>
            <div className="flex gap-1.5">
              {/* Switching tools takes the new tool's version and score from
                  the Linked Data Hub (or blanks them for the curator to
                  enter), so a REVEL score is never read against another
                  tool's thresholds. */}
              <select
                className="flex-1 min-w-0 border rounded p-1 text-xs bg-white"
                value={draft.misAaPredictor}
                onChange={(e) => dispatch(chooseMisAaPredictor(e.target.value))}
              >
                <option value="">Select...</option>
                {Object.keys(MIS_PREDICTOR_THRESHOLDS).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <input
                placeholder="version"
                className="w-14 flex-none border rounded p-1 text-xs"
                value={draft.misAaPredictorVersion}
                onChange={(e) => setField("misAaPredictorVersion", e.target.value)}
              />
              <input
                type="number"
                step="any"
                placeholder="score"
                className="w-16 flex-none border rounded p-1 text-xs font-mono"
                value={draft.misAaScore}
                onChange={(e) => setField("misAaScore", e.target.value)}
              />
            </div>
          </div>
          {initial !== null && (
            <FieldRow dense label="Initial Evidence Points">
              <ScoreBadge code="MIS_PRD_IE" value={initial} size="sm" />
            </FieldRow>
          )}
          {initial !== null && initial > 0 && <PeExonPresenceField dense />}
        </div>
      </div>
    </div>
  );
}

function SpliceEffectPathway() {
  const { draft, setField } = usePeDraft();
  const exonPresence = useAppSelector(selectExonPresence);
  const { misSplResult } = useAppSelector(selectPredictedEffectScores);
  const initial = misSplResult?.initial ?? null;
  const modified = misSplResult?.modified ?? null;
  const withAssay = misSplResult?.withAssay ?? null;
  const likelyPath = draft.misSplImpact === "likely" && !!draft.misSplSubpath;
  const orangePath = draft.misSplImpact === "likely" && (draft.misSplSubpath === "upper-orange" || draft.misSplSubpath === "lower-orange");
  const orangeField = draft.misSplSubpath === "upper-orange" ? "misSplUpperProteinImpact" : "misSplLowerProteinImpact";
  const assayScored = !!draft.misSplAssay && draft.misSplAssay !== "nd" && withAssay !== null && modified !== null;

  return (
    <div className="border border-blue-200 rounded-md bg-white">
      <div className="flex items-center justify-between px-3 py-2 border-b border-blue-100 bg-white">
        <span className="text-xs font-semibold text-gray-800">Splice Effect</span>
        {modified !== null ? <ScoreBadge code="SPL_PRD_" value={modified} /> : <ResultBadge code="SPL_PRD_" />}
      </div>
      <div className="p-3 space-y-3">
        <div className="border border-blue-200 rounded-md divide-y divide-blue-100 bg-white">
          <div className="flex flex-col gap-1.5 py-1.5 px-3 border-l-2 border-blue-300">
            <label className="text-xs font-medium text-gray-700">In silico predictor</label>
            <div className="flex gap-1.5">
              <select className="flex-1 min-w-0 border rounded p-1 text-xs bg-white" value={draft.misSplPredictor} onChange={(e) => setField("misSplPredictor", e.target.value)}>
                {MIS_SPLICE_PREDICTOR_OPTIONS.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
              <input
                placeholder="version"
                className="w-14 flex-none border rounded p-1 text-xs"
                value={draft.misSplPredictorVersion}
                onChange={(e) => setField("misSplPredictorVersion", e.target.value)}
              />
              <input
                type="number"
                step="any"
                placeholder="score"
                className="w-16 flex-none border rounded p-1 text-xs font-mono"
                value={draft.misSplScore}
                onChange={(e) => setField("misSplScore", e.target.value)}
              />
            </div>
          </div>
          <FieldRow dense label="Predicted splice impact">
            <select className="border rounded p-1 text-xs bg-white" value={draft.misSplImpact} onChange={(e) => setField("misSplImpact", e.target.value)}>
              <option value="">Select...</option>
              {Object.entries(SPL_ASSESSMENT_LABEL).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </FieldRow>
          <SplicingAssessmentInfo missense />
          {draft.misSplImpact === "likely" && (
            <FieldRow dense label="Sub-path">
              <select className="border rounded p-1 text-xs bg-white w-full" value={draft.misSplSubpath} onChange={(e) => setField("misSplSubpath", e.target.value)}>
                <option value="">Select...</option>
                <option value="yellow">Frameshift + NMD predicted (yellow)</option>
                <option value="upper-orange">Frameshift, NMD not predicted (orange)</option>
                <option value="lower-orange">No frameshift, NMD not predicted (orange)</option>
              </select>
            </FieldRow>
          )}
        </div>

        {draft.misSplImpact === "likely" && draft.misSplSubpath === "yellow" && initial !== null && (
          <div className="border border-blue-200 rounded-md divide-y divide-blue-100 bg-white">
            <FieldRow dense label="Initial Evidence Points">
              <div className="flex items-center gap-2">
                <ScoreBadge code="SPL_PRD_IE" value={initial} size="sm" />
                <span className="text-xs text-gray-600">NMD via splice predicted</span>
              </div>
            </FieldRow>
          </div>
        )}

        {/* Both orange sub-paths show the 7-tier scale, as in the prototype
            (see ladders.ts for how upper-orange's scoring differs). */}
        {orangePath && (
          <div className="border border-blue-200 rounded-md divide-y divide-blue-100 bg-white">
            <FieldRow stacked label="Initial Evidence Points">
              <CriteriaChoiceList name={orangeField} value={draft[orangeField]} onChange={(v) => setField(orangeField, v)} options={MIS_SPL_ORANGE_LADDER} />
            </FieldRow>
          </div>
        )}

        {/* One Molecular Mechanism x Exon Relevance matrix for all three
            likely sub-paths; it only modifies a positive initial score. */}
        {likelyPath && initial !== null && initial > 0 && (
          <MolecularMechanismMatrixField
            lofMechanism={draft.misSplLofMechanism}
            exonRelevance={exonPresence}
            exonField={<PeExonPresenceField />}
            onLofMechanismChange={(v) => setField("misSplLofMechanism", v)}
            lofMechanismLabel={LOF_MECHANISM_LABEL}
            exonRelevanceLabel={EXON_RELEVANCE_MATRIX_LABEL}
            initialScore={initial}
            modifiedScore={modified}
            fraction={molecularMechanismFraction(exonPresence, draft.misSplLofMechanism)}
            matrixFractionFn={molecularMechanismFraction}
          />
        )}

        {/* Splicing assay for the likely sub-paths: boosts the
            matrix-modified prediction, unlike canonical splice's reduce. */}
        {likelyPath && modified !== null && (
          <div className="border border-blue-200 rounded-md divide-y divide-blue-100 bg-white">
            <FieldRow label="Splice Assay Result">
              <div className="flex flex-col gap-2">
                <div className="flex justify-end -mt-1 mb-1">
                  {assayScored ? <ScoreBadge code="SPL_SPA_" value={(withAssay ?? 0) - modified} size="sm" /> : <ResultBadge code="SPL_SPA_" />}
                </div>
                <label className="flex items-start gap-2 text-xs">
                  <input type="radio" className="mt-1" checked={draft.misSplAssay === "nd"} onChange={() => setField("misSplAssay", "nd")} />
                  No splicing data available — <b className="ml-1">SPL_SPA_ND</b>
                </label>
                {Object.entries(MIS_SPL_ASSAY_BOOST_TIERS).map(([key, tier]) => (
                  <label key={key} className="flex items-start gap-2 text-xs">
                    <input type="radio" className="mt-1" checked={draft.misSplAssay === key} onChange={() => setField("misSplAssay", key)} />
                    {tier.label} — boosts the prediction above by <b className="ml-1">{Math.round(tier.fraction * 100)}%</b>
                  </label>
                ))}
              </div>
            </FieldRow>
            {assayScored && withAssay !== null && (
              <SpaDeltaLine className="px-3 py-2 text-xs text-indigo-600" base={modified} delta={withAssay - modified} combined={withAssay} />
            )}
          </div>
        )}

        {/* Uncertain (blue, fixed 0.0) and unlikely (violet, fixed -1.0):
            canonical splice's independent splice assay tiers, with
            Supplement 6's own caps. */}
        {(draft.misSplImpact === "uncertain" || draft.misSplImpact === "unlikely") && (
          <>
            {initial !== null && (
              <div className="border border-blue-200 rounded-md divide-y divide-blue-100 bg-white">
                <FieldRow dense label="Initial Evidence Points">
                  <ScoreBadge code="SPL_PRD_IE" value={initial} size="sm" />
                </FieldRow>
              </div>
            )}
            <div className="border border-blue-200 rounded-md divide-y divide-blue-100 bg-white">
              <FieldRow label="Splice Assay Result">
                <SpaTierOptions assessment={draft.misSplImpact} value={draft.misSplSpaAssessment} onChange={(v) => setField("misSplSpaAssessment", v)} />
              </FieldRow>
            </div>
            {misSplResult?.reconsider && (
              <div className="border-2 border-amber-300 bg-amber-50 rounded-md p-3 text-xs text-amber-800 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 flex-none mt-0.5" />
                {draft.misSplImpact === "unlikely"
                  ? "The splice assay contradicts the “unlikely” prediction — re-evaluate which path applies to this VBC."
                  : "A pathogenic/likely pathogenic informative variant was found on a path where none should score — re-evaluate which path applies to this VBC."}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function MissenseDualPathway() {
  const { draft } = usePeDraft();
  if (draft.variantType !== "missense") return null;
  return (
    <div className="py-4">
      <h3 className="font-serif text-xs font-bold text-gray-900 mb-3">Initial Impact — Dual Pathway</h3>
      <div className="grid md:grid-cols-2 gap-4">
        <MissenseEffectPathway />
        <SpliceEffectPathway />
      </div>
    </div>
  );
}
