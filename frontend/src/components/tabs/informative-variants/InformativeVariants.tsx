// Informative Variants (prototype sections/InformativeVariantsSection.jsx).
// Entries and the INF comment live in the predictedEffect slice's shared
// draft, which builds on Predicted Effect's variant type; every score comes
// from store/selectors/predictedEffect.ts, which composes lib/scoring.ts.
// So the tab keeps its state across tab switches.
//
// Missense scores informative variants on two pathways (MIS_INF_,
// SPL_INF_) and reports whichever pathway's total wins; every other type
// has one INF code and reports PRD + FXN + INF. The ClinVar same-codon
// search below is for reference: it runs when the record opens
// (store/predictedEffect.ts) and fills nothing in.
import { useState } from "react";
import { AlertTriangle, Lock, Pencil, Plus, X } from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "../../ui/Card";
import { Button } from "../../ui/Button";
import { ExtIcon } from "../../ui/ExtIcon";
import { ScoreBadge, ResultBadge, CodeStatusBadge } from "../../ui/ScoreBadge";
import { SaveEvidenceAndComplete } from "../../ui/MarkComplete";
import { LockedNotice } from "../../ui/LockedNotice";
import { CSpecGuidanceBanner } from "../../ui/CSpecGuidance";
import { Table, THead, TBody, TR, TH, TD } from "../../ui/Table";
import ExternalDataSourcesPanel from "../../ExternalDataSourcesPanel";
import { InformativeVariantModal } from "../../modals/InformativeVariantModal";
import type { InformativeVariantRecord } from "../../../lib/curationDocument";
import { GUIDANCE_DOC_LINKS } from "../../../lib/referenceData";
import { useAppDispatch, useAppSelector } from "../../../store/hooks";
import { editInformativeVariant, fetchCodonVariants } from "../../../store/predictedEffect";
import { useSectionEvidence } from "../../../store/sectionStatus";
import {
  selectInformativeSnapshot,
  selectIsPredictedEffectScoringActive,
  selectPeSectionScores,
  selectPredictedEffectScores,
} from "../../../store/selectors/predictedEffect";
import { selectDisplayVariant } from "../../../store/selectors/variant";
import {
  informativeVariantAdded,
  informativeVariantRemoved,
  selectCodonVariantsLookup,
  selectPeDraft,
  setPeField,
} from "../../../store/slices/predictedEffect";
import { selectInheritanceSet } from "../../../store/slices/record";
import { markComplete, publishSectionScore, selectSectionComplete, unmarkComplete } from "../../../store/slices/status";
import { setActiveTab } from "../../../store/slices/ui";

const AA_CATEGORY_LABEL: Record<string, string> = {
  "same-codon": "Same codon, same amino acid change",
  "distinct-aa": "Distinct amino acid change",
  motif: "Robustly-defined motif bonus (+2.0, one-time)",
};

function InfVariantCard({ entry, onEdit, onRemove }: { entry: InformativeVariantRecord; onEdit: () => void; onRemove: () => void }) {
  const isMotif = entry.aaCategory === "motif";
  return (
    <div className="flex items-center justify-between text-xs border border-gray-200 rounded-md px-2 py-1.5 bg-white">
      <div className="min-w-0">
        <span className="font-mono text-xs">{entry.variantId}</span>
        {isMotif ? (
          <span className="text-blue-700 ml-2">{AA_CATEGORY_LABEL.motif}</span>
        ) : (
          <>
            <span className="text-gray-700 ml-2">{entry.classification}</span>
            {entry.pathway === "aa" && entry.aaCategory && <span className="text-gray-500 text-xs ml-2">({AA_CATEGORY_LABEL[entry.aaCategory]})</span>}
          </>
        )}
      </div>
      <div className="flex items-center gap-2 flex-none">
        <button onClick={onEdit} className="text-gray-500 hover:text-blue-600" title="Edit variant">
          <Pencil className="h-3 w-3" />
        </button>
        <button onClick={onRemove} className="text-gray-500 hover:text-red-500" title="Remove variant">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

function InfVariantList({
  entries,
  onEdit,
  onRemove,
  emptyText,
}: {
  entries: InformativeVariantRecord[];
  onEdit: (entry: InformativeVariantRecord) => void;
  onRemove: (entry: InformativeVariantRecord) => void;
  emptyText: string;
}) {
  if (entries.length === 0) return <p className="text-xs text-gray-500 italic mt-2">{emptyText}</p>;
  return (
    <div className="mt-2 space-y-1">
      {entries.map((entry) => (
        <InfVariantCard key={entry.id} entry={entry} onEdit={() => onEdit(entry)} onRemove={() => onRemove(entry)} />
      ))}
    </div>
  );
}

const InformativeVariants = () => {
  const dispatch = useAppDispatch();
  const inheritanceSet = useAppSelector(selectInheritanceSet);
  const scoringActive = useAppSelector(selectIsPredictedEffectScoringActive);
  const complete = useAppSelector((state) => selectSectionComplete(state, "informative-variants"));
  const draft = useAppSelector(selectPeDraft);
  const { misAaResult, misSplResult, misWinner, peCmpScore, peInfCode, peParentCode, peTotalScore } = useAppSelector(selectPredictedEffectScores);
  const sectionScores = useAppSelector(selectPeSectionScores);
  const { geneSymbol, proteinChange } = useAppSelector(selectDisplayVariant);
  const codonVariants = useAppSelector(selectCodonVariantsLookup);
  // Saved while the INF inputs match the last Save Evidence.
  const { evidenceSaved, setEvidenceSaved } = useSectionEvidence("informative-variants", selectInformativeSnapshot);

  const variantType = draft.variantType;
  const isMissense = variantType === "missense";
  const allVariants = draft.informativeVariants;
  // Splice Effect's informative variants wait for a predicted splice impact
  // (and, for "likely", its sub-path) on Predicted Effect.
  const splicePathChosen = !!draft.misSplImpact && (draft.misSplImpact !== "likely" || !!draft.misSplSubpath);

  const codes = isMissense ? "MIS_INF_, SPL_INF_" : peInfCode || peParentCode || "";
  const sectionEvent = { section: "informative-variants", label: `Informative Variants (${codes})`, codes } as const;
  // Save Evidence publishes the parent code's total (PRD + FXN + INF, or
  // missense's winning pathway), which the sidebar, header and Summary read.
  const saveEvidence = () => {
    setEvidenceSaved(true);
    dispatch(publishSectionScore({ ...sectionEvent, score: sectionScores.informative }));
  };
  const toggleComplete = (checked: boolean) => dispatch(checked ? markComplete(sectionEvent) : unmarkComplete(sectionEvent));

  // The entry being edited, or null while the form adds a new one.
  const [showVariantModal, setShowVariantModal] = useState(false);
  const [editingVariant, setEditingVariant] = useState<InformativeVariantRecord | null>(null);
  const closeVariantModal = () => {
    setShowVariantModal(false);
    setEditingVariant(null);
  };
  const startEdit = (entry: InformativeVariantRecord) => {
    setEditingVariant(entry);
    setShowVariantModal(true);
  };
  const addVariant = (entry: InformativeVariantRecord) => {
    dispatch(informativeVariantAdded(entry));
    closeVariantModal();
  };
  // Replaced in place by id, so the entry keeps its position and notes
  // tagged to it stay attached; audit-logged as "Informative variant
  // edited".
  const saveEditedVariant = (entry: InformativeVariantRecord) => {
    dispatch(editInformativeVariant(entry));
    closeVariantModal();
  };
  const removeVariant = (entry: InformativeVariantRecord) => dispatch(informativeVariantRemoved(entry.id));

  return (
    <div className="space-y-4">
      <Card tone="action" className="!bg-blue-50">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Informative Variants Scoring</CardTitle>
            <div className="flex items-center gap-3">
              {scoringActive && variantType && inheritanceSet && (
                <Button size="sm" className="gap-1.5" onClick={() => setShowVariantModal(true)}>
                  <Plus className="h-4 w-4" /> Add Informative Variant
                </Button>
              )}
              {scoringActive && variantType && (
                <SaveEvidenceAndComplete
                  sectionKey="informative-variants"
                  complete={complete}
                  completeDisabledReason="Click Save Evidence before checking Tab Completed."
                  evidenceSaved={evidenceSaved}
                  saveDisabled={draft.variantTypeAutoFilled}
                  saveDisabledReason="confirm the Variant Type filled in from Ensembl VEP on the Predicted Effect tab."
                  onSaveEvidence={saveEvidence}
                  onToggleComplete={toggleComplete}
                />
              )}
              {scoringActive && peInfCode && (
                <div className="flex items-center gap-2">
                  <CodeStatusBadge code={peInfCode} status={draft.infStatus} rawValue={peCmpScore} ready />
                </div>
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
              Select a variant type on the Predicted Effect tab before adding informative variants.
            </div>
          ) : (
            <>
              <CSpecGuidanceBanner links={GUIDANCE_DOC_LINKS.informativeVariants} />

              {isMissense ? (
                <div className="grid md:grid-cols-2 gap-4 mt-4">
                  <div className="border border-gray-200 rounded-md p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-gray-800">Missense Effect</span>
                      <div className="flex items-center gap-2">
                        <CodeStatusBadge code="MIS_INF_" status={draft.infAaStatus} rawValue={misAaResult?.inf ?? null} ready />
                      </div>
                    </div>
                    <InfVariantList
                      entries={allVariants.filter((v) => v.pathway === "aa")}
                      onEdit={startEdit}
                      onRemove={removeVariant}
                      emptyText="No informative variants added yet."
                    />
                    <div className="mt-2 pt-2 border-t border-gray-200 flex items-center justify-between text-xs">
                      <span className="text-gray-600">Missense Effect total (MIS_)</span>
                      {misAaResult && misAaResult.total !== null ? <ScoreBadge code="MIS_" value={misAaResult.total} size="sm" /> : <ResultBadge code="MIS_" />}
                    </div>
                  </div>

                  <div className="border border-gray-200 rounded-md p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-gray-800">Splice Effect</span>
                      {splicePathChosen ? (
                        <div className="flex items-center gap-2">
                          <CodeStatusBadge code="SPL_INF_" status={draft.infSplStatus} rawValue={misSplResult?.inf ?? null} ready />
                        </div>
                      ) : (
                        <ResultBadge code="SPL_INF_" />
                      )}
                    </div>
                    {splicePathChosen ? (
                      <InfVariantList
                        entries={allVariants.filter((v) => v.pathway === "splice")}
                        onEdit={startEdit}
                        onRemove={removeVariant}
                        emptyText="No informative variants added yet."
                      />
                    ) : (
                      <p className="text-xs text-gray-600 italic mt-2">Select a predicted splice impact on the Predicted Effect tab first.</p>
                    )}
                    <div className="mt-2 pt-2 border-t border-gray-200 flex items-center justify-between text-xs">
                      <span className="text-gray-600">Splice Effect total (SPL_)</span>
                      {misSplResult && misSplResult.total !== null ? <ScoreBadge code="SPL_" value={misSplResult.total} size="sm" /> : <ResultBadge code="SPL_" />}
                    </div>
                  </div>
                </div>
              ) : (
                <InfVariantList entries={allVariants} onEdit={startEdit} onRemove={removeVariant} emptyText="No informative variants added yet." />
              )}

              {isMissense ? (
                <div className="mt-4 border-2 border-indigo-200 bg-indigo-50 rounded-md p-3">
                  <p className="text-xs text-indigo-900 mb-2">
                    Per Supplement 6, Splice Effect only competes with Missense Effect when its total is positive -- whichever is
                    higher wins, with ties (and any negative Splice Effect total) going to Missense Effect.
                  </p>
                  <div className="flex items-center justify-between pt-2 border-t border-indigo-200">
                    <span className="text-xs font-semibold text-indigo-900">
                      Final total -- {misWinner === "SPL" ? "Splice Effect wins" : "Missense Effect wins"}
                    </span>
                    {peTotalScore !== null ? <ScoreBadge code={misWinner === "SPL" ? "SPL_" : "MIS_"} value={peTotalScore} /> : <ResultBadge code="MIS_/SPL_" />}
                  </div>
                </div>
              ) : (
                <div className="mt-4 border-2 border-indigo-200 bg-indigo-50 rounded-md p-3 flex items-center justify-between">
                  <span className="text-xs font-semibold text-indigo-900">Final total (PRD + FXN + INF)</span>
                  {peTotalScore !== null && peParentCode ? <ScoreBadge code={peParentCode} value={peTotalScore} /> : <ResultBadge code={peParentCode || ""} />}
                </div>
              )}
            </>
          )}
          {scoringActive && variantType && (
            <div className="mt-4 pt-4 border-t border-gray-100">
              <label className="text-xs text-gray-700 block mb-1.5">Comment on Informative Variants (INF)</label>
              <textarea
                className="w-full border border-gray-300 rounded-md p-2 text-xs"
                rows={2}
                placeholder="Summarize the informative variants assessment"
                value={draft.infComment}
                onChange={(e) => dispatch(setPeField({ field: "infComment", value: e.target.value }))}
              />
            </div>
          )}
        </CardContent>
      </Card>

      <Card tone="reference">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Identified Variants in Codon</CardTitle>
              <CardDescription>
                Other variants ClinVar has at the same codon position ({geneSymbol && proteinChange ? `${geneSymbol} ${proteinChange}` : "waiting on gene/protein change"})
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="gap-2 flex-none"
              onClick={() => window.open("https://en.wikipedia.org/wiki/Amino_acid_replacement#Grantham's_distance", "_blank", "noopener,noreferrer")}
            >
              <ExtIcon className="h-4 w-4" />
              View Grantham chart
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {!geneSymbol || !proteinChange ? (
            <p className="text-xs text-gray-500 italic">Waiting on the gene symbol and protein change to be known before this can be searched.</p>
          ) : codonVariants.status === "idle" ? (
            <p className="text-xs text-gray-500 italic">Not fetched yet -- see External Data Sources below.</p>
          ) : codonVariants.status === "loading" ? (
            <p className="text-xs text-gray-500">Searching ClinVar...</p>
          ) : codonVariants.status === "error" ? (
            <p className="text-xs text-red-600 flex items-start gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 flex-none mt-0.5" /> {codonVariants.error}
            </p>
          ) : codonVariants.data && codonVariants.data.length > 0 ? (
            <div className="overflow-x-auto">
              <Table>
                <THead>
                  <TR className="bg-gray-50">
                    <TH>Variant</TH>
                    <TH>Classification</TH>
                    <TH>Review Status</TH>
                    <TH>Link</TH>
                  </TR>
                </THead>
                <TBody>
                  {codonVariants.data.map((v) => (
                    <TR key={v.variationId} className="border-t">
                      <TD className="font-mono text-xs">{v.title || v.variationId}</TD>
                      <TD>{v.classification || <span className="text-gray-500 italic">Not provided</span>}</TD>
                      <TD className="text-xs">{v.reviewStatus || "—"}</TD>
                      <TD>
                        <a href={v.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-blue-600 font-medium">
                          <ExtIcon className="h-3.5 w-3.5" />
                          ClinVar
                        </a>
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
          ) : (
            <p className="text-xs text-gray-500 italic">No other variants found in ClinVar at this codon.</p>
          )}
        </CardContent>
      </Card>

      <ExternalDataSourcesPanel
        sources={[
          {
            key: "clinvarCodon",
            label: "NCBI ClinVar (same-codon search)",
            description: "Other variants ClinVar has at this codon, above -- via esearch/esummary, keyed on gene symbol + protein change.",
            status: codonVariants.status,
            error: codonVariants.error,
            lastFetchedAt: codonVariants.fetchedAt,
            onRetry: () => dispatch(fetchCodonVariants()),
            retryDisabled: !geneSymbol || !proteinChange,
          },
        ]}
      />

      {showVariantModal && (
        <InformativeVariantModal
          isMissense={isMissense}
          key={editingVariant?.id || "new"}
          initialEntry={editingVariant}
          onClose={closeVariantModal}
          onSave={editingVariant ? saveEditedVariant : addVariant}
        />
      )}
    </div>
  );
};

export default InformativeVariants;
