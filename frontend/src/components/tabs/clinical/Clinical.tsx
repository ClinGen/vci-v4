// Clinical and Locus (prototype sections/ClinicalAndLocusSection.jsx).
// Inputs live in the clinical slice and scores come from
// store/selectors/clinical.ts, so the tab keeps its state across tab
// switches. Adding or editing a proband or the case-control study replaces
// the tab's content with that form (VAS:1991-2041).
import { useState } from "react";
import { Plus } from "lucide-react";
import { EXON_PRESENCE_OPTIONS } from "../../../lib/scoring";
import { GUIDANCE_DOC_LINKS } from "../../../lib/referenceData";
import { useAppDispatch, useAppSelector } from "../../../store/hooks";
import { useSectionEvidence } from "../../../store/sectionStatus";
import {
  CLINICAL_SECTION_LABEL,
  selectClinicalAuditCodes,
  selectClinicalScores,
  selectClinicalSectionScore,
  selectClinicalSnapshot,
  selectSavedProbands,
} from "../../../store/selectors/clinical";
import {
  discardProbandDraft,
  openCaseControlForm,
  openNewProbandForm,
  selectCaseControl,
  selectLiteratureOnlyEntries,
  selectProbandDraft,
  selectShowCaseControlForm,
  selectShowProbandForm,
} from "../../../store/slices/clinical";
import {
  selectExonPresence,
  selectExonPresenceSetOn,
  selectInheritanceSet,
  setExonPresence,
  type ExonPresence,
} from "../../../store/slices/record";
import { markComplete, publishSectionScore, selectSectionComplete, unmarkComplete } from "../../../store/slices/status";
import { setActiveTab } from "../../../store/slices/ui";
import { ScoredCasesTable } from "../../ScoredCasesTable";
import { Button } from "../../ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../ui/Card";
import { GuidanceButton, GuidanceModal } from "../../ui/CSpecGuidance";
import { ExonPresenceField } from "../../ui/ExonPresenceField";
import { LockedNotice } from "../../ui/LockedNotice";
import { SaveEvidenceAndComplete } from "../../ui/MarkComplete";
import { CaseControlFormPage } from "../../forms/CaseControlFormPage";
import { ProbandFormPage } from "../../forms/ProbandFormPage";

// The tab's label where the exon answer records which tab set it.
const TAB_LABEL = "Clinical and Locus";

function ClinicalAndLocusSection() {
  const dispatch = useAppDispatch();
  const [showGuidance, setShowGuidance] = useState(false);
  const inheritanceSet = useAppSelector(selectInheritanceSet);
  const complete = useAppSelector((state) => selectSectionComplete(state, "clinical"));
  const savedProbands = useAppSelector(selectSavedProbands);
  const caseControl = useAppSelector(selectCaseControl);
  const probandDraft = useAppSelector(selectProbandDraft);
  const literatureOnlyEntries = useAppSelector(selectLiteratureOnlyEntries);
  const exonPresence = useAppSelector(selectExonPresence);
  const exonPresenceSetOn = useAppSelector(selectExonPresenceSetOn);
  const { clnUsesExonPresence } = useAppSelector(selectClinicalScores);
  const sectionScore = useAppSelector(selectClinicalSectionScore);
  const clinicalCodes = useAppSelector(selectClinicalAuditCodes);
  const { evidenceSaved, setEvidenceSaved } = useSectionEvidence("clinical", selectClinicalSnapshot);

  const hasClinicalEvidence = savedProbands.length > 0 || caseControl.saved;
  const guidanceLinks = GUIDANCE_DOC_LINKS.clinicalAndLocus;

  // Save Evidence publishes the section's CLN figure, which the sidebar,
  // header and Summary total read.
  const saveEvidence = () => {
    setEvidenceSaved(true);
    dispatch(publishSectionScore({ section: "clinical", label: CLINICAL_SECTION_LABEL, codes: clinicalCodes, score: sectionScore }));
  };

  const toggleComplete = (checked: boolean) => {
    const event = { section: "clinical", label: CLINICAL_SECTION_LABEL, codes: clinicalCodes } as const;
    dispatch(checked ? markComplete(event) : unmarkComplete(event));
  };

  return (
    <>
      <Card tone="action" className="!bg-blue-50">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Clinical and Locus Evidence</CardTitle>
              <CardDescription>Clinical data related to this variant</CardDescription>
            </div>
            <div className="flex items-center gap-3">
              <GuidanceButton links={guidanceLinks} onClick={() => setShowGuidance(true)} />
              {hasClinicalEvidence && (
                <SaveEvidenceAndComplete
                  sectionKey="clinical"
                  complete={complete}
                  completeDisabledReason="Click Save Evidence before checking Tab Completed."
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
          ) : (
            <div className="space-y-4">
              {/* Two independent kinds of evidence */}
              <div className="flex flex-wrap gap-2">
                <Button className="gap-2" onClick={() => dispatch(openNewProbandForm())}>
                  <Plus className="h-4 w-4" /> Add proband data
                </Button>
                {!caseControl.saved && (
                  <Button variant="outline" className="gap-2" onClick={() => dispatch(openCaseControlForm())}>
                    <Plus className="h-4 w-4" /> Add case-control study
                  </Button>
                )}
              </div>
              {!!probandDraft.source && (
                <p className="text-xs text-amber-700 -mt-2">
                  You have an unsaved proband draft in progress ({probandDraft.label || "unlabeled"}) {"—"} "Add proband data" will
                  resume it.{" "}
                  <button className="underline hover:no-underline" onClick={() => dispatch(discardProbandDraft())}>
                    Discard it and start fresh instead
                  </button>
                  .
                </p>
              )}
              <p className="text-xs text-gray-500 -mt-2">
                Individually-counted probands and case-control studies can both apply to this variant. Every source curated here will
                display in the Literature tab.
              </p>

              {/* The record's exon question, shared with Predicted Effect.
                  Asked here once something on this tab is scaled by it; an
                  answer given on Predicted Effect shows either way. */}
              {(clnUsesExonPresence || exonPresence) && (
                <div className={`border rounded-md bg-white ${clnUsesExonPresence && !exonPresence ? "border-amber-300" : "border-blue-200"}`}>
                  <ExonPresenceField
                    value={exonPresence}
                    setOn={exonPresenceSetOn}
                    onChange={(value) => dispatch(setExonPresence({ value: value as ExonPresence, tabLabel: TAB_LABEL }))}
                    thisTab={TAB_LABEL}
                    options={EXON_PRESENCE_OPTIONS}
                    effect={
                      clnUsesExonPresence
                        ? `Supplement 4: CLN_AFF and CLN_DNV points apply in full for All, are halved for Most, and read Not Evaluated for Few${exonPresence ? "" : " — and until this is answered"}.`
                        : "Not used on this tab yet: it scales CLN_AFF and CLN_DNV once an affected proband (or a de novo case-control study) is added."
                    }
                  />
                </div>
              )}

              {/* Probands and the case-control study in one table; Edit and
                  the per-code comments live there. */}
              {hasClinicalEvidence && <ScoredCasesTable />}

              {literatureOnlyEntries.length > 0 && (
                <p className="text-xs text-gray-500">
                  {literatureOnlyEntries.length} additional source{literatureOnlyEntries.length === 1 ? "" : "s"} curated elsewhere or
                  removed from this record {"—"} see the{" "}
                  <button className="text-blue-600 underline" onClick={() => dispatch(setActiveTab("literature-for-variant"))}>
                    Literature tab
                  </button>{" "}
                  to review and optionally move into scoring here.
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* The prototype also writes per-code guidance (CLN_AFF, CLN_DNV,
          CLN_CCS, LOC_PHE, LOC_SEG, LOC, CLN_UAF, CLN_ALT) as children of
          this modal, which doesn't render children, so it never shows
          there either. */}
      {showGuidance && <GuidanceModal links={guidanceLinks} onClose={() => setShowGuidance(false)} />}
    </>
  );
}

// An open form takes over the tab. The forms stay open if the curator
// switches tabs and come back with them.
const Clinical = () => {
  const showProbandForm = useAppSelector(selectShowProbandForm);
  const showCaseControlForm = useAppSelector(selectShowCaseControlForm);
  if (showProbandForm) return <ProbandFormPage />;
  if (showCaseControlForm) return <CaseControlFormPage />;
  return <ClinicalAndLocusSection />;
};

export default Clinical;
