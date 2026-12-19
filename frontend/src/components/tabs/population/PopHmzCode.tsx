// POP_HMZ, Homozygous / Hemizygous Occurrences (prototype
// PopulationObservationsSection.jsx:683-827).
import { AlertTriangle } from "lucide-react";
import { FieldRow } from "../../ui/Modal";
import { CodeStatusBadge } from "../../ui/ScoreBadge";
import { POP_HMZ_SCORING_MODES } from "../../../lib/scoring";
import { useAppDispatch, useAppSelector } from "../../../store/hooks";
import { selectPopulationScores } from "../../../store/selectors/population";
import {
  selectGnomadLookup,
  selectPopFrq,
  selectPopHmz,
  setPopHmzField,
  setPopHmzScoringMode,
  type PopHmzTextField,
} from "../../../store/slices/population";
import { selectModeOfInheritance } from "../../../store/slices/record";
import { OverrideFields, ScoringModeRow, SourceFieldRow } from "./PopulationFields";

export function PopHmzCode() {
  const dispatch = useAppDispatch();
  const popHmz = useAppSelector(selectPopHmz);
  const qcFlags = useAppSelector(selectPopFrq).qcFlags;
  const scores = useAppSelector(selectPopulationScores);
  const gnomadData = useAppSelector(selectGnomadLookup).data;
  const modeOfInheritance = useAppSelector(selectModeOfInheritance).value;

  const set = (field: PopHmzTextField) => (value: string) => dispatch(setPopHmzField({ field, value }));
  const sourceLabel = gnomadData?.datasetLabel || "gnomAD v4.1.1";
  const { popHmzStatus, popHmzIncludesHemi, popHmzOccurrences } = scores;
  const { homozygoteCount, hemizygoteCount } = popHmz;
  // Hemizygote entry is for X-chromosome variants only. Before any fetch
  // there's no chromosome to check, so it stays hidden.
  const showHemizygotes = !!gnomadData?.isXChromosome;

  return (
    <div className={`py-3 border-b border-gray-200 ${popHmzStatus === "na" ? "bg-gray-50" : ""}`}>
      <div className="flex items-center justify-between mb-2">
        <h3 className={`font-serif text-xs font-bold ${popHmzStatus === "na" ? "text-gray-500 line-through" : "text-gray-900"}`}>
          POP_HMZ — Homozygous / Hemizygous Occurrences
        </h3>
        <div className="flex items-center gap-2">
          <CodeStatusBadge code="POP_HMZ" status={popHmzStatus} rawValue={scores.popHmzValue} ready={true} />
        </div>
      </div>

      {scores.popFrqAlone ? (
        <p className="mb-2 text-xs text-gray-600">
          Not Applicable: POP_FRQ is classifying this variant alone (Figure 1, {"≥"}15{"×"} DAFT with no P/LP classification elsewhere).
          The fields below are kept for when that changes.
        </p>
      ) : (
        !scores.popHmzHasTableRow && (
          <div className="mb-2 px-3 py-2.5 bg-amber-50 border border-amber-200 rounded-md">
            <p className="flex items-start gap-1.5 text-amber-800 text-xs">
              <AlertTriangle className="h-3.5 w-3.5 flex-none mt-0.5" />
              <span>
                Supplement 3 Table 7 has no row for {modeOfInheritance || "this Mode of Inheritance"}, so POP_HMZ isn&apos;t scored
                automatically. Use Manual with a rationale, or ND/NA.
              </span>
            </p>
          </div>
        )
      )}

      <div className="border border-blue-200 rounded-md divide-y divide-blue-100 bg-white">
        {/* Outside the locked fieldset below, or an ND/NA override would
            grey out the only control that can undo it. */}
        <ScoringModeRow
          modes={POP_HMZ_SCORING_MODES}
          mode={popHmz.scoringMode}
          setMode={(mode) => dispatch(setPopHmzScoringMode(mode))}
          warning={
            popHmz.scoringMode === "auto" && qcFlags.length
              ? `${qcFlags.join(", ")} set in POP_FRQ above — a segdup or low-complexity region can produce spurious homozygote calls. Correct the count below, or change Scoring to override this code.`
              : null
          }
        />

        {popHmz.scoringMode !== "auto" && (
          <OverrideFields
            code="POP_HMZ"
            mode={popHmz.scoringMode}
            value={popHmz.overrideValue}
            setValue={set("overrideValue")}
            rationale={popHmz.rationale}
            setRationale={set("rationale")}
          />
        )}

        <fieldset
          disabled={popHmzStatus !== "score"}
          className={`border-0 m-0 p-0 min-w-0 divide-y divide-blue-100 ${popHmzStatus !== "score" ? "opacity-50" : ""}`}
        >
          <FieldRow
            split
            label="Number of homozygotes"
            info={
              gnomadData && homozygoteCount === String(gnomadData.totalHom) ? (
                <span className="text-gray-600">Auto-populated from gnomAD&apos;s homozygote count (below). Edit if a different source applies.</span>
              ) : homozygoteCount.trim() === "" ? (
                <span className="text-gray-600">Not yet populated — fetch gnomAD data below, or enter manually.</span>
              ) : (
                "Manually edited — no longer matches gnomAD's homozygote count."
              )
            }
          >
            <input
              type="number"
              step="1"
              className="w-40 border rounded-md p-1.5 text-xs font-mono"
              value={homozygoteCount}
              onChange={(e) => set("homozygoteCount")(e.target.value)}
            />
          </FieldRow>

          {/* Its own field rather than summed into the count above: whether
              hemizygotes count depends on the mode of inheritance, which can
              change after gnomAD filled both, so the score re-derives. */}
          {showHemizygotes && (
            <FieldRow
              split
              label="Number of hemizygotes"
              info={
                popHmzIncludesHemi ? (
                  <span className="text-gray-600">
                    Counted toward POP_HMZ alongside homozygotes, per the X-linked row of the criteria table above (&quot;Homozygous or
                    Hemizygous&quot;).
                  </span>
                ) : (
                  <span className="text-gray-600">
                    Not counted toward POP_HMZ for the current Mode of Inheritance — only X-linked inheritance scores hemizygous
                    observations. Shown for reference.
                  </span>
                )
              }
            >
              <input
                type="number"
                step="1"
                className={`w-40 border rounded-md p-1.5 text-xs font-mono ${popHmzIncludesHemi ? "" : "text-gray-500"}`}
                value={hemizygoteCount}
                onChange={(e) => set("hemizygoteCount")(e.target.value)}
              />
            </FieldRow>
          )}

          {popHmzOccurrences !== null && (
            <FieldRow split label="Occurrences scored">
              <span className="font-mono text-xs">
                {showHemizygotes && popHmzIncludesHemi && hemizygoteCount.trim() !== ""
                  ? `${homozygoteCount || 0} hom + ${hemizygoteCount} hemi = ${popHmzOccurrences}`
                  : `${popHmzOccurrences}`}
              </span>
            </FieldRow>
          )}

          <SourceFieldRow
            label={showHemizygotes ? "Homozygote/hemizygote count source" : "Homozygote count source"}
            defaultLabel={sourceLabel}
            option={popHmz.sourceOption}
            other={popHmz.sourceOther}
            setOption={set("sourceOption")}
            setOther={set("sourceOther")}
          />
        </fieldset>

        {/* Outside the fieldset for the same reason as POP_FRQ's. */}
        <div className="px-3 py-2.5">
          <label className="text-xs text-gray-700 block mb-1.5">Comment for Summary</label>
          <textarea
            className="w-full border border-gray-300 rounded-md p-2 text-xs"
            rows={2}
            placeholder="Summary text of POP_HMZ assessment"
            value={popHmz.comment}
            onChange={(e) => set("comment")(e.target.value)}
          />
        </div>
      </div>
    </div>
  );
}
