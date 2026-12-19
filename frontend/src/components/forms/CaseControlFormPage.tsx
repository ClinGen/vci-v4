// The case-control form (prototype components/CaseControlFormPage.jsx): a
// full-page takeover of the Clinical tab while the record's case-control
// study is added or edited (VAS:1991-2041), laid out like the proband
// form so the tab's two evidence forms read as the same kind of thing.
// The sidebar collapses to its rail while it's open (slices/ui.ts follows
// the open and close actions).
//
// Grey on the left for what the source reports, blue on the right for
// what scores. A study is a cohort statistic, not an individual
// observation, so there's no observation type: the left column starts at
// Source.
//
// The study lives in the clinical slice and the form edits it in place
// (there's no separate draft), so closing keeps what was typed. Nothing
// counts until the first Save. Save and Remove go through the thunks in
// store/clinical.ts: Save stamps when and under which criteria document
// it was curated and logs "Case-control study saved/updated"; Remove moves
// the study to the Literature tab and logs the removal.
import { AlertTriangle, Check, ChevronLeft } from "lucide-react";
import { INHERITANCE_OPTIONS, PROBAND_SOURCE_OPTIONS, PROBAND_SOURCE_OPTION_LABELS } from "../../lib/referenceData";
import { CLN_CCS_SCORING_MODES, CLN_DNV_RATE_OPTIONS, CLN_DNV_REGION_OPTIONS, clnCcsNeedsStatistician, clnDnvApplicable } from "../../lib/scoring";
import type { ClnCcsExtraInput } from "../../lib/curationDocument";
import { removeCaseControlFromClinicalLocus, saveCaseControl } from "../../store/clinical";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { selectCaseControlDnvNeedsRate, selectCaseControlSaveBlocker, selectClinicalScores } from "../../store/selectors/clinical";
import {
  closeCaseControlForm,
  selectCaseControl,
  setCaseControlExtraField,
  setCaseControlField,
  type CaseControlTextField,
} from "../../store/slices/clinical";
import { selectModeOfInheritance } from "../../store/slices/record";
import SourceDetailFields from "../SourceDetailFields";
import { Button } from "../ui/Button";
import { FieldNote, NumberInput, Select, TextArea, TextInput } from "../ui/FormControls";
import { FieldRow, ModalSection } from "../ui/Modal";
import { OverflowMenu, OverflowMenuItem } from "../ui/OverflowMenu";
import { ResultBadge, ScoreBadge } from "../ui/ScoreBadge";

// Scrolls to whatever is blocking Save and focuses it if it can take
// focus (same as the proband form).
function focusBlockingField(id: string | null) {
  if (!id) return;
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.focus({ preventScroll: true });
}

export function CaseControlFormPage() {
  const dispatch = useAppDispatch();
  const study = useAppSelector(selectCaseControl);
  const modeOfInheritance = useAppSelector(selectModeOfInheritance).value;
  // The study's CLN_CCS and cohort de novo values from its fields as they
  // stand, saved or not.
  const { clnCcsValue, clnCcsDnvValue, clnCcsIsEligible } = useAppSelector(selectClinicalScores);
  const saveBlocker = useAppSelector(selectCaseControlSaveBlocker);
  const dnvNeedsRate = useAppSelector(selectCaseControlDnvNeedsRate);
  const { extra } = study;

  const setField = (field: CaseControlTextField, value: string) => dispatch(setCaseControlField({ field, value }));
  const setExtra = (field: keyof ClnCcsExtraInput, value: string) => dispatch(setCaseControlExtraField({ field, value }));

  const ccsManual = extra.scoringMode === "manual";
  const needsStatistician = clnCcsNeedsStatistician(study.oddsRatio);
  // Which de novo table applies under these inheritance patterns depends
  // on the individual's zygosity or sex, which a cohort doesn't have.
  const cohortLevelDnvBlocked = modeOfInheritance.startsWith("Semidominant") || modeOfInheritance.startsWith("X-linked recessive");

  const closeForm = () => dispatch(closeCaseControlForm());

  return (
    <div className="space-y-4">
      {/* Page header: breadcrumb and actions */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="min-w-0">
          <button onClick={closeForm} className="flex items-center gap-1 text-xs text-blue-700 hover:underline mb-1">
            <ChevronLeft className="h-3.5 w-3.5" /> Clinical and Locus
          </button>
          <h2 className="font-serif text-lg font-bold text-gray-900">{study.saved ? "Edit case-control study" : "Add case-control study"}</h2>
        </div>
        <div className="flex items-center gap-3 flex-none">
          {/* Spelled out and clickable, as on the proband form: it jumps to
              and focuses the field. */}
          {saveBlocker.reason && (
            <button
              type="button"
              onClick={() => focusBlockingField(saveBlocker.targetId)}
              className="text-xs text-amber-700 hover:underline text-right max-w-[16rem]"
            >
              {saveBlocker.reason}
            </button>
          )}
          <Button variant="outline" size="sm" onClick={closeForm}>
            Cancel
          </Button>
          <Button
            size="sm"
            className="gap-1"
            disabled={!!saveBlocker.reason}
            title={saveBlocker.reason || undefined}
            onClick={() => dispatch(saveCaseControl())}
          >
            <Check className="h-3.5 w-3.5" /> Save
          </Button>
          <OverflowMenu>
            {study.saved ? (
              // Closes the form itself (caseControlRemoved).
              <OverflowMenuItem danger onClick={() => dispatch(removeCaseControlFromClinicalLocus())}>
                Remove from Clinical and Locus
              </OverflowMenuItem>
            ) : (
              <p className="px-3 py-2 text-xs text-gray-500 italic">No actions until this study is saved.</p>
            )}
          </OverflowMenu>
        </div>
      </div>

      {/* [&>section:last-child]:mb-0 trims ModalSection's own bottom margin
          so each panel's padding reads evenly. */}
      <div className="grid gap-4 items-start lg:grid-cols-2">
        {/* Source column (grey, sticky) */}
        <div className="rounded-lg border border-gray-200 bg-gray-100/70 p-3 lg:sticky lg:top-0 [&>section:last-child]:mb-0">
          <h3 className="font-serif text-sm font-bold text-gray-800 mb-2.5">Source &amp; study</h3>

          <ModalSection tone="neutral" id="section-source" title="Source">
            <FieldRow stacked label="Source" required empty={!study.source}>
              <Select id="cc-source" value={study.source} onChange={(e) => setField("source", e.target.value)}>
                <option value="">Select Source</option>
                {PROBAND_SOURCE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {PROBAND_SOURCE_OPTION_LABELS[opt] || opt}
                  </option>
                ))}
              </Select>
            </FieldRow>
            <SourceDetailFields
              stacked
              source={study.source}
              pmid={study.sourcePmid}
              setPmid={(v) => setField("sourcePmid", v)}
              labName={study.sourceLabName}
              setLabName={(v) => setField("sourceLabName", v)}
              databaseName={study.sourceDatabaseName}
              setDatabaseName={(v) => setField("sourceDatabaseName", v)}
              otherDescription={study.sourceOtherDescription}
              setOtherDescription={(v) => setField("sourceOtherDescription", v)}
            />
            {study.source && (
              <>
                <FieldRow stacked label="Curated Disease/Condition (MONDO)">
                  <TextInput
                    placeholder="e.g. Li-Fraumeni syndrome (MONDO:0018875)"
                    value={study.curatedDisease}
                    onChange={(e) => setField("curatedDisease", e.target.value)}
                  />
                </FieldRow>
                <FieldRow stacked label="Curated Mode of Inheritance">
                  <Select value={study.curatedMoi} onChange={(e) => setField("curatedMoi", e.target.value)}>
                    <option value="">Select...</option>
                    {INHERITANCE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                </FieldRow>
                <FieldNote>Confirm the mode of inheritance and the disease align between this source and the curated MOI/Disease.</FieldNote>
              </>
            )}
          </ModalSection>

          {study.source && (
            <ModalSection tone="neutral" id="section-general" title="Study details">
              <FieldRow stacked label="Label" required empty={!study.label}>
                <TextInput
                  id="cc-label"
                  placeholder="e.g. Smith et al. 2021 cohort"
                  value={study.label}
                  onChange={(e) => setField("label", e.target.value)}
                />
              </FieldRow>
            </ModalSection>
          )}
        </div>

        {/* Scoring column (blue) */}
        <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-3 [&>section:last-child]:mb-0">
          {!study.source ? (
            <div className="border border-dashed border-blue-300 rounded-md p-8 text-center text-xs text-gray-500 bg-white">
              Select a Source to begin scoring this study.
            </div>
          ) : (
            <>
              <div className="flex items-baseline justify-between gap-3 flex-wrap mb-2.5">
                <h3 className="font-serif text-sm font-bold text-gray-800">Case-control study — cohort-level evidence</h3>
                <span className="text-[11px] text-gray-500">Independent of any individually-counted probands</span>
              </div>

              <ModalSection
                id="section-cln-ccs"
                title="Case-Control Study (CLN_CCS)"
                badge={
                  clnCcsValue !== null ? (
                    <ScoreBadge code="CLN_CCS" value={clnCcsValue} />
                  ) : (
                    <ResultBadge code="CLN_CCS" value={study.oddsRatio || ccsManual ? "Not Evaluated" : "ND"} />
                  )
                }
              >
                <FieldRow label="Unrelated cases with VBC">
                  <NumberInput min="0" step="1" className="!w-32" value={study.caseCount} onChange={(e) => setField("caseCount", e.target.value)} />
                </FieldRow>
                <FieldRow label="Total case cohort size">
                  <NumberInput min="0" step="1" className="!w-32" value={study.cohortSize} onChange={(e) => setField("cohortSize", e.target.value)} />
                </FieldRow>
                <FieldRow label="Odds Ratio">
                  <NumberInput min="0" step="any" className="!w-32" value={study.oddsRatio} onChange={(e) => setField("oddsRatio", e.target.value)} />
                </FieldRow>
                <FieldRow label="95% CI excludes 1.0?">
                  <Select value={study.ciExcludes1} onChange={(e) => setField("ciExcludes1", e.target.value)}>
                    <option value="">Select...</option>
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </Select>
                </FieldRow>
                {(study.caseCount || study.cohortSize) && !clnCcsIsEligible && (
                  <FieldNote tone="warning" className="flex items-start gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 flex-none mt-0.5" />
                    <span>
                      Case-control criteria not met (Supplement 4 recommends ≥ 5 cases with the variant in a cohort of ≥ 100) — consider
                      individual proband counting instead.
                    </span>
                  </FieldNote>
                )}
                <FieldRow label="Scoring">
                  <Select value={extra.scoringMode} onChange={(e) => setExtra("scoringMode", e.target.value)}>
                    {CLN_CCS_SCORING_MODES.map((m) => (
                      <option key={m.key} value={m.key}>
                        {m.label} ({m.hint})
                      </option>
                    ))}
                  </Select>
                </FieldRow>
                {!ccsManual && needsStatistician && (
                  <FieldNote tone="warning" className="flex items-start gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 flex-none mt-0.5" />
                    <span>
                      OR is 5.0 or less. Supplement 4 says to consult a statistician for a lesser point assignment, and that an OR near or
                      below 1.0 should be evidence of benignity — but gives no values, so CLN_CCS is Not Evaluated. Switch Scoring to Manual
                      to enter the value agreed with a statistician.
                    </span>
                  </FieldNote>
                )}
                {ccsManual && (
                  <div className="bg-amber-50">
                    <FieldRow label="CLN_CCS value" required empty={extra.manualValue === ""}>
                      <NumberInput step="0.5" className="!w-32" value={extra.manualValue} onChange={(e) => setExtra("manualValue", e.target.value)} />
                    </FieldRow>
                    <FieldRow label="Rationale" required empty={!extra.manualRationale.trim()}>
                      <TextArea
                        rows={2}
                        placeholder="e.g. Value agreed with statistician; OR 3.2 (95% CI 1.8–5.6)"
                        value={extra.manualRationale}
                        onChange={(e) => setExtra("manualRationale", e.target.value)}
                      />
                    </FieldRow>
                    {(!extra.manualRationale.trim() || extra.manualValue === "") && (
                      <FieldNote tone="warning">A manual value needs both a value and a rationale before it counts.</FieldNote>
                    )}
                  </div>
                )}
                <FieldNote>
                  Automatic: +4.0 when the odds ratio exceeds 5.0 and the 95% CI excludes 1.0; 0.0 when the OR exceeds 5.0 but the CI
                  includes 1.0. Only positive CLN_CCS points make CLN_AFF, CLN_UAF and CLN_ALT Not Applicable; a study scoring 0.0 leaves
                  individual proband counting in place.
                </FieldNote>
              </ModalSection>

              <ModalSection
                id="section-cln-dnv"
                title="de novo (CLN_DNV)"
                badge={clnCcsDnvValue !== null ? <ScoreBadge code="CLN_DNV" value={clnCcsDnvValue} /> : <ResultBadge code="CLN_DNV" />}
                note="For a de novo case identified within this cohort, not tied to an individual proband record."
              >
                <FieldRow label="Phenotype Consistency">
                  <Select value={study.dnvPhenotypicSpecificity} onChange={(e) => setField("dnvPhenotypicSpecificity", e.target.value)}>
                    <option value="">Select...</option>
                    <option>Specific for MDE</option>
                    <option>Consistent with MDE</option>
                    <option>Not consistent</option>
                  </Select>
                </FieldRow>
                <FieldRow label="de novo status">
                  <Select value={study.dnvStatus} onChange={(e) => setField("dnvStatus", e.target.value)}>
                    <option value="">Select...</option>
                    <option>Is de novo</option>
                    <option>Not de novo</option>
                    <option>Unknown</option>
                  </Select>
                </FieldRow>
                {study.dnvStatus === "Is de novo" && (
                  <>
                    <FieldRow label="Parental confirmation">
                      <Select value={study.dnvParentalConfirmation} onChange={(e) => setField("dnvParentalConfirmation", e.target.value)}>
                        <option value="">Select...</option>
                        <option>Confirmed</option>
                        <option>Not confirmed</option>
                      </Select>
                    </FieldRow>
                    <FieldRow label="Variant location">
                      <Select value={extra.dnvRegion} onChange={(e) => setExtra("dnvRegion", e.target.value)}>
                        <option value="">Select...</option>
                        {CLN_DNV_REGION_OPTIONS.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </Select>
                    </FieldRow>
                    {dnvNeedsRate && (
                      <FieldRow label="Overall rate of de novo for this MDE">
                        <Select value={extra.dnvRate} onChange={(e) => setExtra("dnvRate", e.target.value)}>
                          <option value="">Select...</option>
                          {CLN_DNV_RATE_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </Select>
                      </FieldRow>
                    )}
                  </>
                )}
                {!clnDnvApplicable(modeOfInheritance) && (
                  <FieldNote tone="warning">
                    De novo evidence is not used for mitochondrial inheritance (Supplement 4) — CLN_DNV is Not Applicable for this record.
                  </FieldNote>
                )}
                {cohortLevelDnvBlocked && (
                  <FieldNote tone="warning" className="flex items-start gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 flex-none mt-0.5" />
                    <span>
                      {modeOfInheritance} needs the individual&apos;s zygosity/sex to know whether Table 1 or Table 2 applies — that
                      isn&apos;t available at the cohort level. Enter this case as an individual proband instead so CLN_DNV can be scored.
                    </span>
                  </FieldNote>
                )}
              </ModalSection>

              {/* The curator's own commentary sits with the scoring it
                  describes, as on the proband form. */}
              <ModalSection id="section-comment" title="Comment">
                <FieldRow label="General Comment">
                  <TextArea
                    placeholder="Visible to any curator viewing this source in the Literature tab..."
                    value={study.generalComment}
                    onChange={(e) => setField("generalComment", e.target.value)}
                  />
                </FieldRow>
              </ModalSection>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
