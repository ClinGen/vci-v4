// POP_FRQ, Population Frequency (prototype
// PopulationObservationsSection.jsx:481-681).
import { AlertTriangle } from "lucide-react";
import { FieldRow } from "../../ui/Modal";
import { CodeStatusBadge } from "../../ui/ScoreBadge";
import { cspecFieldHint } from "../../../lib/cspecGuidance";
import { GNOMAD_V4_TYPICAL_AN, POP_FRQ_SCORING_MODES, alleleNumberShareOfTypical, isLowAlleleNumber } from "../../../lib/scoring";
import { useAppDispatch, useAppSelector } from "../../../store/hooks";
import { selectClinvarLookup } from "../../../store/selectors/clinvar";
import { selectPopulationScores } from "../../../store/selectors/population";
import {
  selectGnomadLookup,
  selectPopFrq,
  setPopFrqField,
  setPopFrqOtherSourcePlp,
  setPopFrqScoringMode,
  setQcFlags,
  type PopFrqTextField,
} from "../../../store/slices/population";
import { selectCriteriaDoc } from "../../../store/slices/record";
import { CONTROL_W, DaftMethodRow, OtherSourcePlpCheck, OverrideFields, QcFlagPicker, ScoringModeRow, SourceFieldRow } from "./PopulationFields";

export function PopFrqCode() {
  const dispatch = useAppDispatch();
  const popFrq = useAppSelector(selectPopFrq);
  const scores = useAppSelector(selectPopulationScores);
  const gnomad = useAppSelector(selectGnomadLookup);
  const criteriaDoc = useAppSelector(selectCriteriaDoc);
  const clinvar = useAppSelector(selectClinvarLookup);

  const set = (field: PopFrqTextField) => (value: string) => dispatch(setPopFrqField({ field, value }));
  const gnomadData = gnomad.data;
  const sourceLabel = gnomadData?.datasetLabel || "gnomAD v4.1.1";
  const { popFrqStatus, popFrqNoFaf } = scores;
  // Locked where the inputs have nothing to say: No FAF (there is no
  // frequency) and ND/NA (the curator closed the question). Manual keeps
  // them editable: the observed FAF is worth recording even when it isn't
  // what's scored.
  const inputsLocked = popFrqNoFaf || popFrqStatus !== "score";
  // Supplement 3 warns that a low allele number makes the FAF unreliable
  // whatever the FAF says (isLowAlleleNumber has the spec text).
  const lowAn = !!gnomadData && isLowAlleleNumber(gnomadData.totalAn);
  const anShare = gnomadData ? alleleNumberShareOfTypical(gnomadData.totalAn) : null;
  const vbcFaf = popFrq.vbcFaf;

  return (
    <div className={`py-3 border-b border-gray-200 ${popFrqStatus === "na" ? "bg-gray-50" : ""}`}>
      <div className="flex items-center justify-between mb-2">
        <h3 className={`font-serif text-xs font-bold ${popFrqStatus === "na" ? "text-gray-500 line-through" : "text-gray-900"}`}>
          POP_FRQ — Population Frequency
        </h3>
        <div className="flex items-center gap-2">
          <CodeStatusBadge code="POP_FRQ" status={popFrqStatus} rawValue={scores.popFrqFinalValue} ready={true} />
        </div>
      </div>

      {/* Figure 1's consequences, stated where the score that caused them
          lives, so codes don't silently stop counting on other tabs. */}
      {scores.popFrqAlone ? (
        <div className="mb-2 px-3 py-2.5 bg-amber-50 border border-amber-200 rounded-md">
          <p className="flex items-start gap-1.5 text-amber-800 text-xs">
            <AlertTriangle className="h-3.5 w-3.5 flex-none mt-0.5" />
            <span>
              POP_FRQ is {"−"}6.0 and the variant has no P/LP classification elsewhere. Per Supplement 3 Figure 1,{" "}
              <strong>all other criteria are Not Applicable</strong> {"—"} including POP_HMZ below {"—"} and the variant is classified on
              POP_FRQ alone once this section is saved. Evidence already entered on other tabs is kept, not deleted, and counts again if
              the answer below changes.
            </span>
          </p>
        </div>
      ) : (
        scores.popFrqSuppressesCln && (
          <div className="mb-2 px-3 py-2.5 bg-amber-50 border border-amber-200 rounded-md space-y-1.5">
            <p className="flex items-start gap-1.5 text-amber-800 text-xs">
              <AlertTriangle className="h-3.5 w-3.5 flex-none mt-0.5" />
              <span>
                At {"−"}3.0 or below, Supplement 3 (Figure 1) makes the affected and de novo case evidence Not Applicable.{" "}
                <strong>CLN_AFF and CLN_DNV no longer contribute</strong> to the total for this variant. CLN_UAF, CLN_ALT and CLN_CCS are
                unaffected and still count.
              </span>
            </p>
            {/* An open question, flagged rather than guessed at (see the CLN
                applicability comment in lib/scoring.ts). */}
            <p className="pl-5 text-amber-800 text-xs">
              Unresolved: Figure 1 also says de novo observations with confirmed parentage &quot;may be applied with caution&quot; in this
              bin, which the body text doesn&apos;t support. Until that&apos;s clarified, confirmed de novo cases are withdrawn along with the
              rest of CLN_DNV.
            </p>
          </div>
        )
      )}

      {scores.popFrqNeedsPlpCheck && (
        <OtherSourcePlpCheck
          value={popFrq.otherSourcePlp}
          setValue={(answer) => dispatch(setPopFrqOtherSourcePlp(answer))}
          note={popFrq.otherSourcePlpNote}
          setNote={set("otherSourcePlpNote")}
          missing={scores.popFrqPlpCheckMissing}
          clinvarClassification={clinvar.summary?.classification || null}
          clinvarStatus={clinvar.status}
        />
      )}

      <div className="border border-blue-200 rounded-md divide-y divide-blue-100 bg-white">
        <ScoringModeRow
          modes={POP_FRQ_SCORING_MODES}
          mode={popFrq.scoringMode}
          setMode={(mode) => dispatch(setPopFrqScoringMode(mode))}
          note={
            gnomad.status === "not-found" && popFrqNoFaf
              ? `Set automatically — ${sourceLabel} was queried and has no record of this variant.`
              : null
          }
          warning={
            popFrq.scoringMode === "auto" && popFrq.qcFlags.length
              ? `${popFrq.qcFlags.join(", ")} set. If that makes the FAF unreliable, change Scoring to Manual, or to ND/NA to stop scoring this code.`
              : null
          }
        />

        <fieldset
          disabled={inputsLocked}
          className={`border-0 m-0 p-0 min-w-0 divide-y divide-blue-100 ${inputsLocked ? "opacity-50" : ""}`}
        >
          {/* DAFT and FAF carry a heavier label: they produce the score; the
              rows below them qualify it. */}
          <FieldRow
            split
            required
            strong
            empty={!popFrq.daft.trim()}
            label="Disease Allele Frequency Threshold (DAFT)"
            info={cspecFieldHint(criteriaDoc)}
          >
            <input
              type="number"
              step="any"
              className={`${CONTROL_W} border rounded-md p-1.5 text-xs font-mono`}
              value={popFrq.daft}
              onChange={(e) => set("daft")(e.target.value)}
            />
          </FieldRow>

          <DaftMethodRow methodKey={popFrq.daftMethodKey} setMethodKey={set("daftMethodKey")} />

          <FieldRow
            split
            required
            strong
            empty={!vbcFaf.trim()}
            label="Filtering Allele Frequency (FAF)"
            info={
              /* Checked before "not yet populated": after a fetch that
                 returned no FAF, the field is blank for a reason, and
                 telling the curator to fetch again would send them in a
                 circle. */
              gnomadData && !gnomadData.hasFaf && vbcFaf.trim() === "" ? (
                <span className="text-gray-600">
                  {sourceLabel} reports no filtering allele frequency for this variant {"—"} an allele count of {gnomadData.totalAc} is too
                  low to establish a 95% confidence interval, so gnomAD leaves it blank rather than calling it zero. Enter one from another
                  source, or set Scoring to {"“"}No FAF available{"”"}.
                </span>
              ) : gnomadData && vbcFaf === gnomadData.grpmaxFaf ? (
                <span className="text-gray-600">
                  Auto-populated from gnomAD&apos;s total GroupMax Filtering AF (below). Edit if a different source applies.
                </span>
              ) : vbcFaf.trim() === "" ? (
                <span className="text-gray-600">Not yet populated — fetch gnomAD data below, or enter manually.</span>
              ) : (
                "Manually edited — no longer matches gnomAD's total GroupMax Filtering AF."
              )
            }
          >
            <input
              type="number"
              step="any"
              className={`${CONTROL_W} border rounded-md p-1.5 text-xs font-mono`}
              placeholder="e.g. 0.00034"
              value={vbcFaf}
              onChange={(e) => set("vbcFaf")(e.target.value)}
            />
          </FieldRow>

          {/* Directly under the FAF: it's an argument about that number. */}
          {lowAn && gnomadData && anShare !== null && (
            <div className="px-3 py-2.5 bg-amber-50">
              <p className="flex items-start gap-1.5 text-amber-800 text-xs">
                <AlertTriangle className="h-3.5 w-3.5 flex-none mt-0.5" />
                <span>
                  Allele number is <span className="font-mono">{gnomadData.totalAn.toLocaleString()}</span> {"—"}{" "}
                  {(anShare * 100).toFixed(1)}% of the {"~"}
                  {GNOMAD_V4_TYPICAL_AN.toLocaleString()} typical for gnomAD v4. Supplement 3 warns that a low denominator widens the
                  FAF&apos;s confidence interval and can yield a frequency that isn&apos;t valid. Its example, MSH2 c.942+3A{">"}T, has an allele
                  number of 7,040 and a FAF that would earn {"−"}6.0 despite being Pathogenic in ClinVar. Check coverage at this locus before
                  scoring from this FAF.
                </span>
              </p>
            </div>
          )}

          <SourceFieldRow
            label="Allele frequency source"
            defaultLabel={sourceLabel}
            option={popFrq.faSourceOption}
            other={popFrq.faSourceOther}
            setOption={set("faSourceOption")}
            setOther={set("faSourceOther")}
          />

          <QcFlagPicker flags={popFrq.qcFlags} checked={!!gnomadData} setFlags={(flags) => dispatch(setQcFlags(flags))} sourceLabel={sourceLabel} />
        </fieldset>

        {/* Outside the locked fieldset, unlike the prototype (which puts it
            inside): No FAF, ND and NA all require a rationale, and a locked
            box would leave the code Not Evaluated and Save Evidence blocked
            with no way to type one. POP_HMZ's is outside its fieldset too. */}
        {popFrq.scoringMode !== "auto" && (
          <OverrideFields
            code="POP_FRQ"
            mode={popFrq.scoringMode}
            value={popFrq.overrideValue}
            setValue={set("overrideValue")}
            rationale={popFrq.rationale}
            setRationale={set("rationale")}
          />
        )}

        {/* Stays editable under No FAF, ND and NA: an overridden code is the
            one most in need of an explanation in the summary. */}
        <div className="px-3 py-2.5">
          <label className="text-xs text-gray-700 block mb-1.5">Comment for Summary</label>
          <textarea
            className="w-full border border-gray-300 rounded-md p-2 text-xs"
            rows={2}
            placeholder="Summary text of POP_FRQ assessment"
            value={popFrq.comment}
            onChange={(e) => set("comment")(e.target.value)}
          />
        </div>
      </div>
    </div>
  );
}
