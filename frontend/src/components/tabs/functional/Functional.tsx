// Functional Data (prototype sections/FunctionalDataSection.jsx). Entries
// and the FXN comment live in the predictedEffect slice's shared draft,
// which builds on Predicted Effect's variant type; every score comes from
// store/selectors/predictedEffect.ts, which composes lib/scoring.ts. So the
// tab keeps its state across tab switches.
//
// Missense scores functional evidence on two pathways (MIS_FXN_, SPL_FXN_),
// each entry counting toward the one it names; every other type has one
// FXN code (NUL_FXN, CDS_FXN or SPL_FXN).
import { useState, type ReactNode } from "react";
import { ExternalLink, Lock, Pencil, Plus, X } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "../../ui/Card";
import { Button } from "../../ui/Button";
import { ScoreBadge, CodeStatusBadge } from "../../ui/ScoreBadge";
import { SaveEvidenceAndComplete } from "../../ui/MarkComplete";
import { LockedNotice } from "../../ui/LockedNotice";
import { CSpecGuidanceBanner } from "../../ui/CSpecGuidance";
import { Table, THead, TBody, TR, TH, TD } from "../../ui/Table";
import { FunctionalEvidenceModal } from "../../modals/FunctionalEvidenceModal";
import type { FunctionalEvidenceRecord } from "../../../lib/curationDocument";
import { GUIDANCE_DOC_LINKS } from "../../../lib/referenceData";
import { functionalEvidencePoints, hasFunctionalEvidence, type FunctionalEvidenceContributionStatus } from "../../../lib/scoring";
import { formatSignedScore } from "../../../lib/utils";
import { useAppDispatch, useAppSelector } from "../../../store/hooks";
import { editFunctionalEvidence } from "../../../store/predictedEffect";
import { useSectionEvidence } from "../../../store/sectionStatus";
import {
  selectFunctionalContributions,
  selectFunctionalSnapshot,
  selectIsPredictedEffectScoringActive,
  selectPeSectionScores,
  selectPredictedEffectScores,
} from "../../../store/selectors/predictedEffect";
import { selectDisplayVariant } from "../../../store/selectors/variant";
import { functionalEvidenceAdded, functionalEvidenceRemoved, selectPeDraft, setPeField } from "../../../store/slices/predictedEffect";
import { selectInheritanceSet } from "../../../store/slices/record";
import { markComplete, publishSectionScore, selectSectionComplete, unmarkComplete } from "../../../store/slices/status";
import { setActiveTab } from "../../../store/slices/ui";

const KIND_LABEL: Record<FunctionalEvidenceRecord["kind"], string> = { mave: "MAVE", literature: "Literature", "model-organism": "Model Organism" };

// How an entry's points did (or didn't) count toward its pathway's total,
// per Supplement 20's rules for combining assays
// (functionalEvidenceContributions in lib/scoring.ts).
function ContributionNote({ status }: { status?: FunctionalEvidenceContributionStatus }) {
  if (!status) return null;
  if (status.reason === "excluded") {
    return <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 border border-gray-300">Excluded from score</span>;
  }
  if (status.reason === "superseded") {
    return (
      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
        Superseded by stronger same-readout evidence
      </span>
    );
  }
  if (status.reason === "conflicting-summed") {
    return (
      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
        Conflicting same-readout evidence -- summed
      </span>
    );
  }
  return null;
}

function EvidenceCard({
  entry,
  status,
  onEdit,
  onRemove,
}: {
  entry: FunctionalEvidenceRecord;
  status?: FunctionalEvidenceContributionStatus;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const points = functionalEvidencePoints(entry);
  return (
    <div className={`border rounded-md p-3 bg-white ${status && !status.counted ? "border-gray-200 opacity-70" : "border-gray-200"}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 uppercase">{KIND_LABEL[entry.kind]}</span>
            {points !== null ? <ScoreBadge code="" value={points} /> : <span className="text-[10px] font-mono text-gray-500">Incomplete</span>}
            <ContributionNote status={status} />
          </div>
          <div className="text-xs text-gray-800 mt-1 font-mono break-all">{entry.kind === "mave" ? entry.source || "—" : `ID ${entry.source || "—"}`}</div>
          {entry.functionalReadout && <div className="text-xs text-gray-600 mt-0.5">Readout: {entry.functionalReadout}</div>}
          {entry.kind === "model-organism" ? (
            <div className="text-xs text-gray-600 mt-0.5">{entry.modelOrganism || "—"}</div>
          ) : (
            <div className="text-xs text-gray-600 mt-0.5">
              {entry.assayId && <>Assay {entry.assayId} · </>}
              {entry.numPathogenicControls || 0} pathogenic / {entry.numBenignControls || 0} benign controls
              {entry.resultRange && <> — VBC in {entry.resultRange} range</>}
            </div>
          )}
          {entry.comment && (
            <div className="text-xs text-blue-700 mt-1">
              <span className="font-semibold">Comment:</span> {entry.comment}
            </div>
          )}
        </div>
        <div className="flex items-center gap-2 flex-none">
          <button className="text-gray-500 hover:text-blue-600" onClick={onEdit} title="Edit evidence">
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button className="text-gray-500 hover:text-red-500" onClick={onRemove} title="Remove evidence">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

// The prediction + functional value, held until Informative Variants adds
// to it. No evidence code names it, so it shows as plain text rather than
// a ScoreBadge, and nothing shows until the prediction is resolved.
function CombinedTotal({ label, value }: { label: string; value: number | null | undefined }) {
  if (value === null || value === undefined) return null;
  return (
    <div className="mt-2 pt-2 border-t border-gray-200 flex items-center justify-between text-xs">
      <span className="text-gray-600">{label}</span>
      <span className="font-mono font-semibold text-gray-800">{formatSignedScore(value)}</span>
    </div>
  );
}

// One missense pathway's entries.
function EvidenceList({
  title,
  badgeCode,
  entries,
  statusByEntryId,
  total,
  hasAny,
  status,
  onEdit,
  onRemove,
  warning,
  combined,
}: {
  title: string;
  badgeCode: string;
  entries: FunctionalEvidenceRecord[];
  statusByEntryId: Map<string, FunctionalEvidenceContributionStatus>;
  total: number;
  hasAny: boolean;
  status: string;
  onEdit: (entry: FunctionalEvidenceRecord) => void;
  onRemove: (entry: FunctionalEvidenceRecord) => void;
  warning?: ReactNode;
  combined: ReactNode;
}) {
  return (
    <div className="border border-gray-200 rounded-md">
      <div className="flex items-center justify-between px-3 py-2 border-b border-gray-200 bg-gray-50 gap-2 flex-wrap">
        <span className="text-xs font-semibold text-gray-800">{title}</span>
        <CodeStatusBadge code={badgeCode} status={status} rawValue={total} ready={hasAny} />
      </div>
      <div className="p-3 space-y-2">
        {warning}
        {status !== "score" ? (
          <p className="text-xs text-gray-500 italic">Marked {status === "nd" ? "No Data" : "Not Applicable"} -- doesn't contribute to the classification total.</p>
        ) : entries.length > 0 ? (
          entries.map((entry) => (
            <EvidenceCard key={entry.id} entry={entry} status={statusByEntryId.get(entry.id)} onEdit={() => onEdit(entry)} onRemove={() => onRemove(entry)} />
          ))
        ) : (
          <p className="text-xs text-gray-500 italic">No functional evidence added yet.</p>
        )}
        {combined}
      </div>
    </div>
  );
}

const Functional = () => {
  const dispatch = useAppDispatch();
  const inheritanceSet = useAppSelector(selectInheritanceSet);
  const scoringActive = useAppSelector(selectIsPredictedEffectScoringActive);
  const complete = useAppSelector((state) => selectSectionComplete(state, "functional"));
  const draft = useAppSelector(selectPeDraft);
  const { misAaResult, misSplResult, peCombinedPredFxnDisplay, peFxnCode, peInitialCode } = useAppSelector(selectPredictedEffectScores);
  const contributions = useAppSelector(selectFunctionalContributions);
  const sectionScores = useAppSelector(selectPeSectionScores);
  const { caid } = useAppSelector(selectDisplayVariant);
  // Saved while the FXN inputs match the last Save Evidence.
  const { evidenceSaved, setEvidenceSaved } = useSectionEvidence("functional", selectFunctionalSnapshot);

  const variantType = draft.variantType;
  const isMissense = variantType === "missense";
  const evidence = draft.functionalEvidence;
  const mavedbHref = caid ? `https://www.mavedb.org/mavemd?search=${caid}&searchType=clinGenAlleleId` : "https://www.mavedb.org/";

  const codes = isMissense ? "MIS_FXN_, SPL_FXN_" : peFxnCode || "";
  const sectionEvent = { section: "functional", label: `Functional Evidence (${codes})`, codes } as const;
  // Save Evidence publishes the score the sidebar, header and Summary read.
  // Missense's two pathways have no single FXN score, so it publishes none.
  const saveEvidence = () => {
    setEvidenceSaved(true);
    dispatch(publishSectionScore({ ...sectionEvent, score: sectionScores.functional }));
  };
  const toggleComplete = (checked: boolean) => dispatch(checked ? markComplete(sectionEvent) : unmarkComplete(sectionEvent));

  // The entry being edited, or null while the form adds a new one.
  const [showEvidenceModal, setShowEvidenceModal] = useState(false);
  const [editingEntry, setEditingEntry] = useState<FunctionalEvidenceRecord | null>(null);
  const closeEvidenceModal = () => {
    setShowEvidenceModal(false);
    setEditingEntry(null);
  };
  const startEdit = (entry: FunctionalEvidenceRecord) => {
    setEditingEntry(entry);
    setShowEvidenceModal(true);
  };
  const addEvidence = (entry: FunctionalEvidenceRecord) => {
    dispatch(functionalEvidenceAdded(entry));
    closeEvidenceModal();
  };
  // Replaced in place by id, so the entry keeps its position and notes
  // tagged to it stay attached; audit-logged as "Functional evidence
  // edited".
  const saveEditedEvidence = (entry: FunctionalEvidenceRecord) => {
    dispatch(editFunctionalEvidence(entry));
    closeEvidenceModal();
  };
  const removeEvidence = (entry: FunctionalEvidenceRecord) => dispatch(functionalEvidenceRemoved(entry.id));

  return (
    <div className="space-y-4">
      <Card tone="action" className="!bg-blue-50">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Functional Scoring</CardTitle>
            <div className="flex items-center gap-3">
              {scoringActive && variantType && inheritanceSet && (
                <Button size="sm" className="gap-1.5" onClick={() => setShowEvidenceModal(true)}>
                  <Plus className="h-4 w-4" /> Add Functional Evidence
                </Button>
              )}
              {scoringActive && variantType && (
                <SaveEvidenceAndComplete
                  sectionKey="functional"
                  complete={complete}
                  completeDisabledReason="Click Save Evidence before checking Tab Completed."
                  evidenceSaved={evidenceSaved}
                  saveDisabled={draft.variantTypeAutoFilled}
                  saveDisabledReason="confirm the Variant Type filled in from Ensembl VEP on the Predicted Effect tab."
                  onSaveEvidence={saveEvidence}
                  onToggleComplete={toggleComplete}
                />
              )}
              {scoringActive && peFxnCode && !isMissense && (
                <CodeStatusBadge code={peFxnCode} status={draft.fxnStatus} rawValue={contributions.single.total} ready={hasFunctionalEvidence(evidence)} />
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {!inheritanceSet ? (
            <LockedNotice onGoToParameters={() => dispatch(setActiveTab("general-information"))} />
          ) : !scoringActive || !variantType ? (
            <div className="bg-gray-100 border border-gray-200 rounded-md p-4 text-gray-700 flex items-center gap-2 text-xs">
              <Lock className="h-4 w-4 text-gray-500 flex-none" />
              Select a variant type on the Predicted Effect tab before entering functional evidence.
            </div>
          ) : (
            <>
              <CSpecGuidanceBanner
                links={GUIDANCE_DOC_LINKS.functionalData}
                note={
                  isMissense || variantType === "canonical-splice"
                    ? "Note: Splice Assay Results (SPL_SPA evidence such as RT-PCR/RNA-seq/minigene data showing an aberrant splice product) are collected in the Predicted Effect tab."
                    : undefined
                }
              />

              {isMissense ? (
                <div className="grid md:grid-cols-2 gap-4">
                  <EvidenceList
                    title="Missense Effect"
                    badgeCode="MIS_FXN_"
                    entries={evidence.filter((e) => e.pathway === "aa")}
                    statusByEntryId={contributions.aa.statusByEntryId}
                    total={contributions.aa.total}
                    hasAny={hasFunctionalEvidence(evidence, "aa")}
                    status={draft.fxnAaStatus}
                    onEdit={startEdit}
                    onRemove={removeEvidence}
                    combined={<CombinedTotal label="Combined (MIS_PRD_ + MIS_FXN_)" value={misAaResult?.predFxn} />}
                  />
                  <EvidenceList
                    title="Splice Effect"
                    badgeCode="SPL_FXN_"
                    entries={evidence.filter((e) => e.pathway === "splice")}
                    statusByEntryId={contributions.splice.statusByEntryId}
                    total={contributions.splice.total}
                    hasAny={hasFunctionalEvidence(evidence, "splice")}
                    status={draft.fxnSplStatus}
                    onEdit={startEdit}
                    onRemove={removeEvidence}
                    combined={<CombinedTotal label="Combined (SPL_PRD_ + SPL_SPA_ + SPL_FXN_)" value={misSplResult?.predFxn} />}
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  {draft.fxnStatus !== "score" ? (
                    <p className="text-xs text-gray-500 italic">
                      Marked {draft.fxnStatus === "nd" ? "No Data" : "Not Applicable"} -- doesn't contribute to the classification total.
                    </p>
                  ) : evidence.length > 0 ? (
                    evidence.map((entry) => (
                      <EvidenceCard
                        key={entry.id}
                        entry={entry}
                        status={contributions.single.statusByEntryId.get(entry.id)}
                        onEdit={() => startEdit(entry)}
                        onRemove={() => removeEvidence(entry)}
                      />
                    ))
                  ) : (
                    <p className="text-xs text-gray-500 italic">No functional evidence added yet.</p>
                  )}
                  <CombinedTotal
                    label={variantType === "canonical-splice" ? "Combined (SPL_PRD_ + SPL_SPA_ + SPL_FXN_)" : `Combined (${peInitialCode}_ + ${peFxnCode}_)`}
                    value={peCombinedPredFxnDisplay}
                  />
                </div>
              )}
            </>
          )}
          {scoringActive && variantType && (
            <div className="mt-4 pt-4 border-t border-gray-100">
              <label className="text-xs text-gray-700 block mb-1.5">Comment on Functional Assessment (FXN)</label>
              <textarea
                className="w-full border border-gray-300 rounded-md p-2 text-xs"
                rows={2}
                placeholder="Summarize the functional assessment"
                value={draft.fxnComment}
                onChange={(e) => dispatch(setPeField({ field: "fxnComment", value: e.target.value }))}
              />
            </div>
          )}
        </CardContent>
      </Card>

      {showEvidenceModal && (
        <FunctionalEvidenceModal
          isMissense={isMissense}
          key={editingEntry?.id || "new"}
          initialEntry={editingEntry}
          onClose={closeEvidenceModal}
          onSave={editingEntry ? saveEditedEvidence : addEvidence}
        />
      )}

      <Card tone="reference">
        <CardHeader>
          <CardTitle>Functional Data</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="border border-gray-200 rounded-md overflow-hidden bg-white">
            <div className="bg-gray-50 px-4 py-3 border-b border-gray-200">
              <span className="font-serif font-bold text-gray-900">
                External Functional Evidence Resources <span className="font-sans font-normal text-gray-600">(1)</span>
              </span>
              <div className="text-xs text-gray-500 mt-0.5">
                External tools -- search there, then record the resulting evidence above. Not all variants have MAVE data available.
              </div>
            </div>
            <div className="overflow-x-auto">
              <Table>
                <THead className="bg-gray-50">
                  <TR>
                    <TH className="text-center">Resource</TH>
                    <TH className="text-center">Search</TH>
                  </TR>
                </THead>
                <TBody>
                  <TR className="hover:bg-gray-50">
                    <TD className="text-center font-medium text-gray-800">MaveDB</TD>
                    <TD className="text-center">
                      <a
                        href={mavedbHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1 text-blue-600 font-medium hover:text-blue-800"
                      >
                        Search <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </TD>
                  </TR>
                </TBody>
              </Table>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default Functional;
