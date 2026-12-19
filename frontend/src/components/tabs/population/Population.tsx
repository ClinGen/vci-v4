// Population Observations (prototype sections/PopulationObservationsSection.jsx).
// Inputs live in the population slice and scores come from
// store/selectors/population.ts, so the tab keeps its state across tab
// switches. POP_FRQ and POP_HMZ are in PopFrqCode and PopHmzCode, the gnomAD
// reference data in GnomadSection.
import { Card, CardHeader, CardTitle, CardContent } from "../../ui/Card";
import { Button } from "../../ui/Button";
import { ScoreBadge, ResultBadge } from "../../ui/ScoreBadge";
import { SaveEvidenceAndComplete } from "../../ui/MarkComplete";
import { LockedNotice } from "../../ui/LockedNotice";
import { CSpecGuidanceBanner } from "../../ui/CSpecGuidance";
import { ExternalLinkIconSvg } from "../../ui/ExtIcon";
import { useAppDispatch, useAppSelector } from "../../../store/hooks";
import { useSectionEvidence } from "../../../store/sectionStatus";
import { selectPopulationScores } from "../../../store/selectors/population";
import { logAudit } from "../../../store/slices/audit";
import { selectPopulationDirtyKey } from "../../../store/slices/population";
import { selectInheritanceSet } from "../../../store/slices/record";
import {
  markComplete,
  publishSectionScore,
  selectScoringActive,
  selectSectionComplete,
  startScoring,
  unmarkComplete,
} from "../../../store/slices/status";
import { setActiveTab } from "../../../store/slices/ui";
import { GnomadSection } from "./GnomadSection";
import { PopFrqCode } from "./PopFrqCode";
import { PopHmzCode } from "./PopHmzCode";

const SECTION_LABEL = "Population Observations";
const SECTION_CODES = "POP_FRQ, POP_HMZ";

const Population = () => {
  const dispatch = useAppDispatch();
  const inheritanceSet = useAppSelector(selectInheritanceSet);
  const scoringActive = useAppSelector((state) => selectScoringActive(state, "population"));
  const complete = useAppSelector((state) => selectSectionComplete(state, "population"));
  const scores = useAppSelector(selectPopulationScores);
  const { evidenceSaved, setEvidenceSaved } = useSectionEvidence("population", selectPopulationDirtyKey);
  const { popSubtotal, popFrqAlone } = scores;

  // Save Evidence publishes the subtotal the sidebar, header and Summary
  // read; classifiesAlone makes the record total Population's alone.
  const saveEvidence = () => {
    setEvidenceSaved(true);
    dispatch(
      publishSectionScore({
        section: "population",
        label: SECTION_LABEL,
        codes: SECTION_CODES,
        score: popSubtotal !== null ? { code: "POP", value: popSubtotal, classifiesAlone: popFrqAlone } : null,
      }),
    );
  };

  const toggleComplete = (checked: boolean) => {
    const event = { section: "population", label: SECTION_LABEL, codes: SECTION_CODES } as const;
    dispatch(checked ? markComplete(event) : unmarkComplete(event));
  };

  return (
    <div className="space-y-4">
      <Card tone="action" className="!bg-blue-50">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle>Population Observations Evidence Collection and Scoring</CardTitle>
            <div className="flex items-center gap-3">
              {scoringActive && (
                <span className="flex items-center gap-1.5 text-xs font-semibold text-gray-500">
                  POP subtotal
                  {popSubtotal !== null ? <ScoreBadge code="POP" value={popSubtotal} /> : <ResultBadge code="POP" />}
                </span>
              )}
              {scoringActive && (
                <SaveEvidenceAndComplete
                  sectionKey="population"
                  complete={complete}
                  completeDisabledReason="Click Save Evidence before checking Tab Completed."
                  saveDisabled={scores.popRationaleMissing || scores.popFrqPlpCheckMissing}
                  saveDisabledReason={
                    scores.popFrqPlpCheckMissing
                      ? "POP_FRQ is −6.0: answer whether another source classifies this variant P/LP before saving."
                      : "A rationale is required for any code not being scored automatically."
                  }
                  evidenceSaved={evidenceSaved}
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
            <Button
              onClick={() => {
                // Also clears an earlier save (status slice).
                dispatch(startScoring("population"));
                dispatch(logAudit({ action: "Started Population Observations scoring" }));
              }}
            >
              Start Scoring
            </Button>
          ) : (
            <div>
              {/* The prototype also writes POP_FRQ bin and POP_HMZ Table 7
                  guidance (with the matching row highlighted) as children of
                  this banner, which doesn't render children, so it never
                  shows there either. */}
              <CSpecGuidanceBanner
                headerRight={
                  <a
                    href="https://docs.google.com/document/d/1XON2eq4HSM-guWlqitEnb8PghY0quNbA7_1WmmxvLj8/edit?tab=t.0"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-800"
                  >
                    SVCv4 Supplement for Population Database Frequency <ExternalLinkIconSvg />
                  </a>
                }
              />
              <PopFrqCode />
              <PopHmzCode />
            </div>
          )}
        </CardContent>
      </Card>

      <GnomadSection />
    </div>
  );
};

export default Population;
