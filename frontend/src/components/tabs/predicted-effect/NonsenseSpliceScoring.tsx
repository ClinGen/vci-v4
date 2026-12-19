// Predicted Effect for nonsense (Supplement 8) and canonical splice
// (Supplement 11): Initial Impact, the Molecular Mechanism and Exon
// Relevance matrix, and canonical splice's Splicing Assay Evidence
// (PredictedEffectSection.jsx:261-460). Scores come from
// store/selectors/predictedEffect.ts.
import { AlertTriangle } from "lucide-react";
import { CriteriaChoiceList } from "../../ui/CriteriaChoiceList";
import { FieldRow } from "../../ui/Modal";
import { MolecularMechanismMatrixField } from "../../ui/MolecularMechanismMatrixField";
import { ResultBadge, ScoreBadge } from "../../ui/ScoreBadge";
import { MIS_SPLICE_PREDICTOR_OPTIONS, PE_VARIANT_TYPE_LABEL } from "../../../lib/referenceData";
import { EXON_RELEVANCE_MATRIX_LABEL, LOF_MECHANISM_LABEL, SPL_ASSESSMENT_LABEL, molecularMechanismFraction } from "../../../lib/scoring";
import { useAppSelector } from "../../../store/hooks";
import { selectPredictedEffectScores } from "../../../store/selectors/predictedEffect";
import { selectExonPresence } from "../../../store/slices/record";
import { PeExonPresenceField, SpaDeltaLine, SpaTierOptions, SplicingAssessmentInfo } from "./fields";
import { NUL_ALT_START_LADDER, NUL_NO_NMD_LADDER, SPL_FRAMESHIFT_LADDER, SPL_NO_FRAMESHIFT_LADDER } from "./ladders";
import { usePeDraft } from "./usePeDraft";

function NonsenseInitialFields() {
  const { draft, setField } = usePeDraft();
  return (
    <>
      <FieldRow label="NMD Prediction" required empty={!draft.nulNmd}>
        <div className="flex flex-col gap-2">
          <label className="flex items-start gap-2 text-xs">
            <input type="radio" className="mt-1" checked={draft.nulNmd === "predicted"} onChange={() => setField("nulNmd", "predicted")} />
            NMD is predicted: introduced PTC is &gt;50nt upstream of the last exon-exon boundary
          </label>
          <label className="flex items-start gap-2 text-xs">
            <input type="radio" className="mt-1" checked={draft.nulNmd === "not-predicted"} onChange={() => setField("nulNmd", "not-predicted")} />
            NMD is not predicted: PTC in last/only exon, gene doesn&apos;t undergo NMD, or VBC within 50nt of the last exon-exon boundary
          </label>
        </div>
      </FieldRow>
      {draft.nulNmd === "predicted" && (
        <FieldRow label="Alternative Start Codon">
          <div className="flex flex-col gap-2">
            <label className="flex items-start gap-2 text-xs">
              <input type="radio" className="mt-1" checked={draft.nulAltStart === "none"} onChange={() => setField("nulAltStart", "none")} />
              No known alternate functional start codon 3&apos; of VBC — <b className="ml-1">+6.0, NUL_PRD</b>
            </label>
            <label className="flex items-start gap-2 text-xs">
              <input
                type="radio"
                className="mt-1"
                checked={draft.nulAltStart === "predicted-rescue"}
                onChange={() => setField("nulAltStart", "predicted-rescue")}
              />
              Putative alternative start codon 3&apos; of VBC with functional or genetic evidence — evaluate its protein impact (code becomes
              CDS_PRD)
            </label>
          </div>
        </FieldRow>
      )}
      {draft.nulAltStart === "predicted-rescue" && (
        <FieldRow stacked label="Initial Evidence Points">
          <CriteriaChoiceList
            name="nulAltStartFunction"
            value={draft.nulAltStartFunction}
            onChange={(v) => setField("nulAltStartFunction", v)}
            options={NUL_ALT_START_LADDER}
          />
        </FieldRow>
      )}
      {draft.nulNmd === "not-predicted" && (
        <FieldRow stacked label="Initial Evidence Points">
          <CriteriaChoiceList name="nulProteinImpact" value={draft.nulProteinImpact} onChange={(v) => setField("nulProteinImpact", v)} options={NUL_NO_NMD_LADDER} />
        </FieldRow>
      )}
    </>
  );
}

function CanonicalSpliceInitialFields() {
  const { draft, setField } = usePeDraft();
  return (
    <>
      <div className="flex flex-col gap-1.5 py-1.5 px-3 border-l-2 border-blue-300">
        <label className="text-xs font-medium text-gray-700">In silico splice predictor</label>
        <div className="flex gap-1.5">
          <select className="flex-1 min-w-0 border rounded p-1 text-xs bg-white" value={draft.splPredictor} onChange={(e) => setField("splPredictor", e.target.value)}>
            <option value="">Select...</option>
            {MIS_SPLICE_PREDICTOR_OPTIONS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <input
            placeholder="version"
            className="w-14 flex-none border rounded p-1 text-xs"
            value={draft.splPredictorVersion}
            onChange={(e) => setField("splPredictorVersion", e.target.value)}
          />
          <input
            type="number"
            step="any"
            placeholder="score"
            className="w-16 flex-none border rounded p-1 text-xs font-mono"
            value={draft.splScore}
            onChange={(e) => setField("splScore", e.target.value)}
          />
        </div>
      </div>
      <FieldRow label="Splicing Change Assessment" required empty={!draft.splAssessment}>
        <select className="w-full border rounded-md p-2 bg-white text-xs" value={draft.splAssessment} onChange={(e) => setField("splAssessment", e.target.value)}>
          <option value="">Select...</option>
          {Object.entries(SPL_ASSESSMENT_LABEL).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </FieldRow>
      <SplicingAssessmentInfo />
      {draft.splAssessment === "likely" && (
        <FieldRow label="NMD Impact">
          <select className="w-full border rounded-md p-2 bg-white text-xs" value={draft.splNmd} onChange={(e) => setField("splNmd", e.target.value)}>
            <option value="">Select...</option>
            <option value="predicted">NMD predicted (+6.0)</option>
            <option value="not-predicted-frameshift">NMD not predicted, disrupts reading frame — evaluate protein impact</option>
            <option value="not-predicted-no-frameshift">NMD not predicted, no reading-frame impact — evaluate protein impact</option>
          </select>
        </FieldRow>
      )}
      {draft.splNmd === "not-predicted-frameshift" && (
        <FieldRow stacked label="Protein Impact">
          <CriteriaChoiceList name="splProteinImpact" value={draft.splProteinImpact} onChange={(v) => setField("splProteinImpact", v)} options={SPL_FRAMESHIFT_LADDER} />
        </FieldRow>
      )}
      {/* "No frameshift, NMD not predicted" (orange-lower, Supplement 11
          Figure 10): a rescue-codon floor, the frameshift branch's
          %-of-protein tiers, and two low-end tiers for an optional in silico
          protein-deletion tool's damaging/benign call. */}
      {draft.splNmd === "not-predicted-no-frameshift" && (
        <FieldRow stacked label="Protein Impact">
          <CriteriaChoiceList
            name="splNoFrameshiftProteinImpact"
            value={draft.splNoFrameshiftProteinImpact}
            onChange={(v) => setField("splNoFrameshiftProteinImpact", v)}
            options={SPL_NO_FRAMESHIFT_LADDER}
          />
        </FieldRow>
      )}
    </>
  );
}

export function NonsenseSpliceScoring() {
  const { draft, setField } = usePeDraft();
  const exonPresence = useAppSelector(selectExonPresence);
  const { peInitialScore, peInitialCode, peModScore, peSplCombined } = useAppSelector(selectPredictedEffectScores);
  const variantType = draft.variantType;
  if (variantType !== "nonsense" && variantType !== "canonical-splice") return null;
  const lofField = variantType === "nonsense" ? "nulLofMechanism" : "splLofMechanism";
  const lofMechanism = draft[lofField];

  return (
    <>
      {/* ---- Initial Impact ---- */}
      <div className="py-4 border-b border-gray-200">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-serif text-xs font-bold text-gray-900">Initial Impact — {PE_VARIANT_TYPE_LABEL[variantType]}</h3>
          {peInitialScore !== null ? (
            <ScoreBadge code={`${peInitialCode}_IE`} value={peInitialScore} size="sm" />
          ) : (
            <ResultBadge code={peInitialCode ? `${peInitialCode}_IE` : "PRD_IE"} />
          )}
        </div>
        <div className="border border-blue-200 rounded-md divide-y divide-blue-100 bg-white">
          {variantType === "nonsense" ? <NonsenseInitialFields /> : <CanonicalSpliceInitialFields />}
        </div>
      </div>

      {/* ---- Modify Impact: one Molecular Mechanism x Exon Relevance
           matrix for both types (identical percentages in both
           supplements). Missense's exon step sits in each of its pathway
           cards instead. ---- */}
      {peInitialScore !== null && (
        <div className="py-4 border-b border-gray-200">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-serif text-xs font-bold text-gray-900">Molecular Mechanism and Exon Relevance</h3>
            {peModScore !== null && peInitialCode ? <ScoreBadge code={peInitialCode} value={peModScore} /> : <ResultBadge code={peInitialCode || "PRD"} />}
          </div>
          {peInitialScore > 0 && (
            <MolecularMechanismMatrixField
              lofMechanism={lofMechanism}
              exonRelevance={exonPresence}
              exonField={<PeExonPresenceField />}
              onLofMechanismChange={(v) => setField(lofField, v)}
              lofMechanismLabel={LOF_MECHANISM_LABEL}
              exonRelevanceLabel={EXON_RELEVANCE_MATRIX_LABEL}
              initialScore={peInitialScore}
              modifiedScore={peModScore}
              fraction={molecularMechanismFraction(exonPresence, lofMechanism)}
              matrixFractionFn={molecularMechanismFraction}
            />
          )}
        </div>
      )}

      {/* ---- Splicing Assay Evidence (SPL_SPA_, canonical splice only,
           Supplement 11). Combines with the matrix-modified prediction
           above: the likely sub-paths scale it down by a fraction, blue and
           violet add their own points. Nonsense has no such step. ---- */}
      {variantType === "canonical-splice" && peModScore !== null && (
        <div className="py-4 border-b border-gray-200">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-serif text-xs font-bold text-gray-900">Splicing Assay Evidence</h3>
            {peSplCombined && peSplCombined.combined !== null && draft.splSpaAssessment ? (
              <ScoreBadge code="SPL_PRD_/SPA_" value={peSplCombined.combined} size="sm" />
            ) : (
              <ResultBadge code="SPL_SPA" />
            )}
          </div>
          <div className="border border-blue-200 rounded-md divide-y divide-blue-100 bg-white">
            <FieldRow label="Splice Assay Result">
              <SpaTierOptions assessment={draft.splAssessment} value={draft.splSpaAssessment} onChange={(v) => setField("splSpaAssessment", v)} />
            </FieldRow>
          </div>
          {peSplCombined && peSplCombined.reconsider && (
            <div className="mt-3 border-2 border-amber-300 bg-amber-50 rounded-md p-3 text-xs text-amber-800 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 flex-none mt-0.5" />
              The splice assay contradicts the &quot;unlikely&quot; in silico prediction — re-evaluate which path of the flow diagram applies to this
              VBC.
            </div>
          )}
          {peSplCombined && !peSplCombined.reconsider && peSplCombined.spaDelta !== null && peSplCombined.combined !== null && (
            <SpaDeltaLine className="mt-2 text-xs text-indigo-600" base={peModScore} delta={peSplCombined.spaDelta} combined={peSplCombined.combined} />
          )}
        </div>
      )}
    </>
  );
}
