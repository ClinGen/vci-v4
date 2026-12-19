// Pieces Predicted Effect's scoring paths share: the record's exon
// question, the Splicing Change Assessment info panel, the splice assay
// tier radios and the SPL_SPA_ arithmetic line.
import { ExonPresenceField } from "../../ui/ExonPresenceField";
import { InfoButton } from "../../ui/HelpTip";
import {
  EXON_PRESENCE_OPTIONS,
  MIS_SPL_ASSESSMENT_LIKELY_CRITERION,
  SPL_ASSESSMENT_CRITERIA,
  SPL_ASSESSMENT_LABEL,
  SPL_SPA_BLUE_TIERS,
  SPL_SPA_REDUCE_TIERS,
  SPL_SPA_VIOLET_TIERS,
  splSpaMode,
} from "../../../lib/scoring";
import { formatSignedScore } from "../../../lib/utils";
import { useAppDispatch, useAppSelector } from "../../../store/hooks";
import { selectExonPresence, selectExonPresenceSetOn, setExonPresence, type ExonPresence } from "../../../store/slices/record";

const PE_TAB_LABEL = "Predicted Effect";

// The record-level exon question (shared with Clinical and Locus),
// rendered wherever this tab's scoring path uses it: at most one place at
// a time per pathway (PredictedEffectSection.jsx:119-131).
export function PeExonPresenceField({ dense = false }: { dense?: boolean }) {
  const dispatch = useAppDispatch();
  const value = useAppSelector(selectExonPresence);
  const setOn = useAppSelector(selectExonPresenceSetOn);
  return (
    <ExonPresenceField
      dense={dense}
      value={value}
      setOn={setOn}
      onChange={(v) => dispatch(setExonPresence({ value: v as ExonPresence, tabLabel: PE_TAB_LABEL }))}
      thisTab={PE_TAB_LABEL}
      options={EXON_PRESENCE_OPTIONS}
    />
  );
}

// The Splicing Change Assessment select keeps short options; what each
// one means sits here, one click away (reviewer feedback D5, Nov 2026).
// Supplements 6 and 11 give no score cutoff for this call, so the panel
// says so rather than implying one (PredictedEffectSection.jsx:93-115).
export function SplicingAssessmentInfo({ missense = false }: { missense?: boolean }) {
  const criteria = missense ? { ...SPL_ASSESSMENT_CRITERIA, likely: MIS_SPL_ASSESSMENT_LIKELY_CRITERION } : SPL_ASSESSMENT_CRITERIA;
  return (
    <InfoButton title="What each assessment means">
      <dl className="space-y-1.5">
        {Object.entries(criteria).map(([key, text]) => (
          <div key={key}>
            <dt className="font-semibold text-gray-900">{SPL_ASSESSMENT_LABEL[key].split(" — ")[0]}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
      <p className="text-gray-600">
        Supplement {missense ? "6" : "11"} doesn&apos;t give a score cutoff for this call: it&apos;s the analyst&apos;s reading of the in
        silico splice predictor&apos;s output. Record the tool and score above.
      </p>
    </InfoButton>
  );
}

interface SpaTierOptionsProps {
  // The Splicing Change Assessment the tiers belong to (likely, uncertain,
  // unlikely): splSpaMode picks the table.
  assessment: string;
  value: string;
  onChange: (value: string) => void;
}

// "No splicing data available" plus the splice assay tiers for the
// assessment: likely reduces the prediction by a fraction, uncertain (blue)
// and unlikely (violet) add their own points. Canonical splice uses all
// three; missense's Splice Effect pathway uses blue and violet
// (PredictedEffectSection.jsx:418-443, 674-693).
export function SpaTierOptions({ assessment, value, onChange }: SpaTierOptionsProps) {
  const mode = splSpaMode(assessment);
  return (
    <div className="flex flex-col gap-2">
      <label className="flex items-start gap-2 text-xs">
        <input type="radio" className="mt-1" checked={value === "nd"} onChange={() => onChange("nd")} />
        No splicing data available — <b className="ml-1">SPL_SPA_ND</b>
      </label>
      {mode === "reduce" &&
        Object.entries(SPL_SPA_REDUCE_TIERS).map(([key, tier]) => (
          <label key={key} className="flex items-start gap-2 text-xs">
            <input type="radio" className="mt-1" checked={value === key} onChange={() => onChange(key)} />
            {tier.label} — reduces the prediction above by <b className="ml-1">{Math.round(tier.fraction * 100)}%</b>
          </label>
        ))}
      {mode === "independent-blue" &&
        Object.entries(SPL_SPA_BLUE_TIERS).map(([key, tier]) => (
          <label key={key} className="flex items-start gap-2 text-xs">
            <input type="radio" className="mt-1" checked={value === key} onChange={() => onChange(key)} />
            {tier.label} — <b className="ml-1">{formatSignedScore(tier.points)}</b>
          </label>
        ))}
      {mode === "independent-violet" &&
        Object.entries(SPL_SPA_VIOLET_TIERS).map(([key, tier]) => (
          <label key={key} className="flex items-start gap-2 text-xs">
            <input type="radio" className="mt-1" checked={value === key} onChange={() => onChange(key)} />
            {tier.reconsider || tier.points === null ? (
              <>
                {tier.label} — <b className="ml-1 text-amber-700">reconsider path</b>
              </>
            ) : (
              <>
                {tier.label} — <b className="ml-1">{formatSignedScore(tier.points)}</b>
              </>
            )}
          </label>
        ))}
    </div>
  );
}

// "SPL_SPA_ +1.50 (combined: 3.0 + 1.50 = 4.5)": the splice assay's
// effect on the prediction it combines with.
export function SpaDeltaLine({ base, delta, combined, className }: { base: number; delta: number; combined: number; className: string }) {
  const sign = delta >= 0 ? "+" : "−";
  return (
    <div className={className}>
      SPL_SPA_ {sign}
      {Math.abs(delta).toFixed(2)} (combined: {base.toFixed(1)} {sign} {Math.abs(delta).toFixed(2)} = {combined.toFixed(1)})
    </div>
  );
}
