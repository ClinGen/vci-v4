// The proband form (prototype components/ProbandFormPage.jsx): a full-page
// takeover of the Clinical tab while a proband observation is added or
// edited (VAS:1991-2041). The sidebar collapses to its rail while it's
// open (slices/ui.ts follows the open and close actions).
//
// Two columns: grey on the left for what the curator transcribes from the
// source (sticky, so the individual being scored stays on screen), blue on
// the right for the judgments that produce points. The observation type
// (affected, unaffected, alternative cause) decides which codes exist at
// all; switching it is in the page's "⋯" menu, with the multiple-
// individuals toggle and, when editing, Remove.
//
// Everything is in the clinical slice: the draft, its observation type and
// which saved proband it edits. A new draft survives closing the form
// ("Add proband data" resumes it); an abandoned edit is reset. Save and
// Remove go through the thunks in store/clinical.ts, which stamp the
// record and log "Proband saved/updated" or the removal to the audit trail.
//
// No mode-of-inheritance lock here: the only ways in are the Add and Edit
// buttons on the Clinical tab, which are behind that gate already.
import { nanoid } from "@reduxjs/toolkit";
import { Check, ChevronLeft, Plus, X } from "lucide-react";
import type { LocSegObservation, ProbandRecord, ProbandScoringMode } from "../../lib/curationDocument";
import {
  CLN_AFF_LIKELIHOOD_OPTIONS,
  CLN_AFF_SECOND_VARIANT_OPTIONS,
  INHERITANCE_OPTIONS,
  PROBAND_AGE_OPTIONS,
  PROBAND_COUNTRY_OPTIONS,
  PROBAND_SEX_OPTIONS,
  PROBAND_SOURCE_OPTIONS,
  PROBAND_SOURCE_OPTION_LABELS,
  PROBAND_ZYGOSITY_OPTIONS,
} from "../../lib/referenceData";
import {
  CLN_AFF_PLP_EXPLAINS_VALUE,
  CLN_ALT_GENE_RELATIONSHIP_OPTIONS,
  CLN_ALT_SEVERITY_OPTIONS,
  CLN_DNV_RATE_OPTIONS,
  CLN_DNV_REGION_OPTIONS,
  CLN_UAF_SECOND_VARIANT_OPTIONS,
  EXON_PRESENCE_OPTIONS,
  LOC_PHE_ELIGIBILITY_OPTIONS,
  LOC_PHE_YIELD_BINS,
  caseScoreFor,
  clnAffPlpExplainsLabel,
  clnAffScore,
  clnAltApplicable,
  clnDnvApplicable,
  clnDnvNeedsRate,
  clnTableFor,
  clnUafMoiBucket,
  clnUafNeedsAgeCheck,
  locSegEntryPoints,
  locSegMoiBucket,
  locSegRowOptionsFor,
  probandCount,
  type CaseContext,
} from "../../lib/scoring";
import { formatSignedScore } from "../../lib/utils";
import { removeProbandFromClinicalLocus, saveProband } from "../../store/clinical";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { selectClnContext, selectProbandFormContext, selectProbandSaveBlocker } from "../../store/selectors/clinical";
import {
  closeProbandForm,
  selectEditingProbandId,
  selectProbandDraft,
  selectProbandScoringMode,
  setProbandScoringMode,
  updateProbandDraft,
  updateProbandDraftGroup,
  type ProbandDraftGroup,
} from "../../store/slices/clinical";
import {
  selectExonPresence,
  selectExonPresenceSetOn,
  selectModeOfInheritance,
  setExonPresence,
  type ExonPresence,
} from "../../store/slices/record";
import SourceDetailFields from "../SourceDetailFields";
import { Button } from "../ui/Button";
import { ExonPresenceField } from "../ui/ExonPresenceField";
import { FieldNote, NumberInput, Select, TextArea, TextInput } from "../ui/FormControls";
import { HelpTip, InfoButton } from "../ui/HelpTip";
import { FieldRow, ModalSection, ModalSectionGroupLabel } from "../ui/Modal";
import { OverflowMenu, OverflowMenuItem } from "../ui/OverflowMenu";
import { ResultBadge, ScoreBadge } from "../ui/ScoreBadge";

// The tab's label where the exon answer records which tab set it.
const TAB_LABEL = "Clinical and Locus";
// LOC_PHE's top diagnostic-yield bin (lib/scoring.ts), for the warning under LOC_SEG.
const LOC_PHE_TOP_BIN = LOC_PHE_YIELD_BINS[LOC_PHE_YIELD_BINS.length - 1];

// The three mutually exclusive observation types. Each keeps its one-line
// description in the menu: the difference isn't self-evident enough to
// drop it.
const OBSERVATION_TYPES: { value: ProbandScoringMode; label: string; blurb: string }[] = [
  { value: "affected", label: "Affected", blurb: "Individual has the disease entity." },
  { value: "unaffected", label: "Unaffected", blurb: "Carries the variant without the disease entity." },
  { value: "alternative", label: "Alternative cause", blurb: "Another variant explains this phenotype." },
];

// CLN_AFF's gnomAD co-occurrence question applies to these second-variant
// categories.
const CO_OCCURRENCE_CATEGORIES = ["confirmed-trans-plp", "assumed-trans-plp", "confirmed-trans-vus"];

// One row in the LOC_SEG list: an informative relative from this proband's
// own family (Supplement 5, Figure 2).
function SegregationObservationRow({
  entry,
  modeOfInheritance,
  onRemove,
  onUpdate,
}: {
  entry: LocSegObservation;
  modeOfInheritance: string;
  onRemove: () => void;
  onUpdate: (next: LocSegObservation) => void;
}) {
  const rows = locSegRowOptionsFor(modeOfInheritance);
  const opt = rows.find((o) => o.value === entry.optionValue);
  const points = locSegEntryPoints(entry, modeOfInheritance);
  const caveatUnmet = !!opt && !opt.nonSegregation && !!opt.unaffected && (entry.penetranceNearComplete !== "yes" || entry.phaseEstablished !== "yes");
  const nonSegCaveatUnmet = !!opt && !!opt.nonSegregation && entry.nonSegregationConfirmed !== "yes";
  return (
    <div className="border border-gray-200 rounded-md p-2 bg-gray-50 text-xs space-y-1.5">
      <div className="flex items-center gap-2">
        <TextInput
          className="flex-1"
          placeholder="Label (e.g. sibling II-2)"
          value={entry.label}
          onChange={(e) => onUpdate({ ...entry, label: e.target.value })}
        />
        <button onClick={onRemove} className="text-gray-500 hover:text-red-500 flex-none" title="Remove">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <Select
        value={entry.optionValue}
        onChange={(e) => onUpdate({ ...entry, optionValue: e.target.value, penetranceNearComplete: "", phaseEstablished: "", nonSegregationConfirmed: "" })}
      >
        <option value="">Select relative category...</option>
        {rows.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
            {o.nonSegregation ? "" : ` (${formatSignedScore(o.points ?? 0)})`}
          </option>
        ))}
      </Select>
      {opt && !opt.nonSegregation && opt.unaffected && (
        <div className="grid grid-cols-2 gap-2">
          <Select value={entry.penetranceNearComplete} onChange={(e) => onUpdate({ ...entry, penetranceNearComplete: e.target.value })}>
            <option value="">Penetrance near 100%?</option>
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </Select>
          <Select value={entry.phaseEstablished} onChange={(e) => onUpdate({ ...entry, phaseEstablished: e.target.value })}>
            <option value="">Phase established?</option>
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </Select>
        </div>
      )}
      {opt && opt.nonSegregation && (
        <Select value={entry.nonSegregationConfirmed} onChange={(e) => onUpdate({ ...entry, nonSegregationConfirmed: e.target.value })}>
          <option value="">{opt.confirmLabel}</option>
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </Select>
      )}
      {opt && (
        <div className={caveatUnmet || nonSegCaveatUnmet ? "text-xs text-amber-700" : "text-xs text-gray-500"}>
          {opt.nonSegregation
            ? locSegMoiBucket(modeOfInheritance) === "recessive"
              ? "Not counted as benign evidence for autosomal recessive MDEs (Supplement 5)."
              : nonSegCaveatUnmet
                ? "Caveat not confirmed — inconclusive (contributes +0.0)."
                : "Scores LOC_SEG_−4.0 for this locus, and zeroes out LOC_PHE."
            : caveatUnmet
              ? "Penetrance/phasing caveat not confirmed — excluded from the total (contributes +0.0)."
              : `Contributes ${formatSignedScore(points)}.`}
        </div>
      )}
    </div>
  );
}

// Scrolls to whatever is blocking Save and focuses it if it can take
// focus. By id rather than refs: the targets are spread across both
// columns and several conditional branches.
function focusBlockingField(id: string | null) {
  if (!id) return;
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.focus({ preventScroll: true });
}

// Live score badge for one code, from the draft as it stands.
function CodeBadge({ code, draft, modeOfInheritance, clnContext }: { code: string; draft: ProbandRecord; modeOfInheritance: string; clnContext: CaseContext }) {
  const v = caseScoreFor(code, draft, modeOfInheritance, clnContext);
  return v !== null ? <ScoreBadge code={code} value={v} /> : <ResultBadge code={code} />;
}

export function ProbandFormPage() {
  const dispatch = useAppDispatch();
  const probandDraft = useAppSelector(selectProbandDraft);
  const probandScoringMode = useAppSelector(selectProbandScoringMode);
  const editingProbandId = useAppSelector(selectEditingProbandId);
  const modeOfInheritance = useAppSelector(selectModeOfInheritance).value;
  const exonPresence = useAppSelector(selectExonPresence);
  const exonPresenceSetOn = useAppSelector(selectExonPresenceSetOn);
  const clnContext = useAppSelector(selectClnContext);
  const recordContext = useAppSelector(selectProbandFormContext);
  const saveBlocker = useAppSelector(selectProbandSaveBlocker);
  const isEditing = editingProbandId !== null;

  const setField = (patch: Partial<ProbandRecord>) => dispatch(updateProbandDraft(patch));
  const setGroupField = <G extends ProbandDraftGroup, F extends keyof ProbandRecord[G] & string>(group: G, field: F, value: ProbandRecord[G][F]) =>
    dispatch(updateProbandDraftGroup(group, field, value));
  const setObservations = (observations: LocSegObservation[]) => setGroupField("locSeg", "observations", observations);

  // CLN_ALT doesn't apply to autosomal recessive MDEs (Supplement 4), so
  // that observation type isn't offered, and an existing one being edited
  // says why it no longer counts.
  const altApplicable = clnAltApplicable(modeOfInheritance);
  const count = probandCount(probandDraft);
  const clnAffPerIndividual = clnAffScore(modeOfInheritance, probandDraft);
  const tableLabel = clnTableFor(modeOfInheritance, probandDraft);
  const observations = probandDraft.locSeg.observations;
  const isMitochondrial = modeOfInheritance.startsWith("Mitochondrial");
  const { clnAff, clnDnv, clnUaf, clnAlt } = probandDraft;

  const closeForm = () => dispatch(closeProbandForm());
  const removeProband = () => {
    if (editingProbandId === null) return;
    dispatch(removeProbandFromClinicalLocus(editingProbandId));
    dispatch(closeProbandForm());
  };

  const scopeLabel =
    probandScoringMode === "affected"
      ? `Affected proband — ${tableLabel === "biallelic" ? "biallelic" : tableLabel === "monoallelic" ? "monoallelic" : "inheritance not addressed by Supplement 4"}`
      : probandScoringMode === "unaffected"
        ? "Unaffected proband"
        : "Observation of alternative causative variant(s)";

  const badge = (code: string) => <CodeBadge code={code} draft={probandDraft} modeOfInheritance={modeOfInheritance} clnContext={clnContext} />;

  return (
    <div className="space-y-4">
      {/* Page header: breadcrumb and actions */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="min-w-0">
          <button onClick={closeForm} className="flex items-center gap-1 text-xs text-blue-700 hover:underline mb-1">
            <ChevronLeft className="h-3.5 w-3.5" /> Clinical and Locus
          </button>
          <h2 className="font-serif text-lg font-bold text-gray-900">{isEditing ? "Edit proband observation" : "Add proband observation"}</h2>
        </div>
        <div className="flex items-center gap-3 flex-none">
          {/* Spelled out rather than left in a tooltip, and clickable: it
              jumps to and focuses the field. */}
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
            onClick={() => dispatch(saveProband())}
          >
            <Check className="h-3.5 w-3.5" /> Save
          </Button>
          <OverflowMenu>
            {OBSERVATION_TYPES.filter((t) => t.value !== probandScoringMode && (t.value !== "alternative" || altApplicable)).map((t) => (
              <OverflowMenuItem key={t.value} onClick={() => dispatch(setProbandScoringMode(t.value))}>
                <span className="block">Score as {t.label.toLowerCase()}</span>
                <span className="block text-[11px] text-gray-500">{t.blurb}</span>
              </OverflowMenuItem>
            ))}
            {probandScoringMode === "affected" && (
              <OverflowMenuItem
                divider
                checked={probandDraft.multipleProbandsEnabled}
                onClick={() =>
                  setField({
                    multipleProbandsEnabled: !probandDraft.multipleProbandsEnabled,
                    numberOfProbands: probandDraft.multipleProbandsEnabled ? "" : probandDraft.numberOfProbands,
                  })
                }
              >
                Source reports multiple individuals
              </OverflowMenuItem>
            )}
            {isEditing && (
              <OverflowMenuItem divider danger onClick={removeProband}>
                Remove from Clinical and Locus
              </OverflowMenuItem>
            )}
          </OverflowMenu>
        </div>
      </div>

      {/* [&>section:last-child]:mb-0 trims ModalSection's own bottom margin
          so each panel's padding reads evenly. */}
      <div className="grid gap-4 items-start lg:grid-cols-2">
        {/* Identity column (grey, sticky) */}
        <div className="rounded-lg border border-gray-200 bg-gray-100/70 p-3 lg:sticky lg:top-0 [&>section:last-child]:mb-0">
          <h3 className="font-serif text-sm font-bold text-gray-800 mb-2.5">Source &amp; proband</h3>

          <ModalSection tone="neutral" id="section-source" title="Source">
            <FieldRow stacked label="Source" required empty={!probandDraft.source}>
              <Select id="pf-source" value={probandDraft.source} onChange={(e) => setField({ source: e.target.value })}>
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
              source={probandDraft.source}
              pmid={probandDraft.sourceDetail.pmid}
              setPmid={(v) => setGroupField("sourceDetail", "pmid", v)}
              labName={probandDraft.sourceDetail.labName}
              setLabName={(v) => setGroupField("sourceDetail", "labName", v)}
              databaseName={probandDraft.sourceDetail.databaseName}
              setDatabaseName={(v) => setGroupField("sourceDetail", "databaseName", v)}
              otherDescription={probandDraft.sourceDetail.otherDescription}
              setOtherDescription={(v) => setGroupField("sourceDetail", "otherDescription", v)}
            />
            {probandDraft.source && (
              <>
                <FieldRow stacked label="Curated Disease/Condition (MONDO)">
                  <TextInput
                    placeholder="e.g. Li-Fraumeni syndrome (MONDO:0018875)"
                    value={probandDraft.curatedDisease}
                    onChange={(e) => setField({ curatedDisease: e.target.value })}
                  />
                </FieldRow>
                <FieldRow stacked label="Curated Mode of Inheritance">
                  <Select value={probandDraft.curatedMoi} onChange={(e) => setField({ curatedMoi: e.target.value })}>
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

          {probandDraft.source && (
            <>
              <ModalSection tone="neutral" id="section-identification" title="Identification">
                <FieldRow stacked label="Label" required empty={!probandDraft.label}>
                  <TextInput
                    id="pf-label"
                    placeholder="e.g. Family A, individual II-1"
                    value={probandDraft.label}
                    onChange={(e) => setField({ label: e.target.value })}
                  />
                </FieldRow>
                {/* Switched on from the page menu: only the count itself is
                    a field. */}
                {probandScoringMode === "affected" && probandDraft.multipleProbandsEnabled && (
                  <FieldRow stacked label="Number of individuals this record represents">
                    <NumberInput
                      min="1"
                      step="1"
                      placeholder="How many individuals?"
                      value={probandDraft.numberOfProbands}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (v === "" || /^[0-9]+$/.test(v)) setField({ numberOfProbands: v });
                      }}
                    />
                    <FieldNote className="!px-0 !pb-0">
                      CLN_AFF is multiplied by this count, since it&apos;s summed across observations. CLN_DNV is not — a de novo
                      occurrence has to be confirmed per individual.
                    </FieldNote>
                  </FieldRow>
                )}
              </ModalSection>

              <ModalSection tone="neutral" id="section-phenotype" title="Phenotype">
                <FieldRow stacked label="Associated phenotypic features (HPO)" info="Disabled for this prototype -- use the free-text field below instead.">
                  <Select value="" disabled>
                    <option value="">Select HPO term...</option>
                  </Select>
                </FieldRow>
                <FieldRow stacked label="Associated phenotypic features (Free text)" required empty={!probandDraft.freeTextPheno}>
                  <TextInput
                    placeholder="Free-text phenotype description"
                    value={probandDraft.freeTextPheno}
                    onChange={(e) => setField({ freeTextPheno: e.target.value })}
                  />
                </FieldRow>
              </ModalSection>

              <ModalSection tone="neutral" id="section-genotype" title="Genotype">
                <FieldRow stacked label="Zygosity of variant in proband" required empty={!probandDraft.zygosity}>
                  <Select value={probandDraft.zygosity} onChange={(e) => setField({ zygosity: e.target.value })}>
                    <option value="">Select...</option>
                    {PROBAND_ZYGOSITY_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </Select>
                </FieldRow>

                {probandDraft.zygosity === "Compound heterozygous" && (
                  <div className="ml-4 mr-2 my-2 border-l-2 border-gray-300 bg-gray-50 rounded-r-md">
                    <FieldRow stacked label="2nd variant: ClinVar/Allele Registry ID" required empty={!probandDraft.compoundHetVariant.alleleRegistryId}>
                      <TextInput
                        placeholder="e.g. VCV000012345 or CA123456"
                        value={probandDraft.compoundHetVariant.alleleRegistryId}
                        onChange={(e) => setGroupField("compoundHetVariant", "alleleRegistryId", e.target.value)}
                      />
                    </FieldRow>
                    <FieldRow stacked label="2nd variant: Classification" required empty={!probandDraft.compoundHetVariant.classification}>
                      <Select
                        value={probandDraft.compoundHetVariant.classification}
                        onChange={(e) => setGroupField("compoundHetVariant", "classification", e.target.value)}
                      >
                        <option value="">Select...</option>
                        <option>Benign</option>
                        <option>Likely Benign</option>
                        <option>VUS</option>
                        <option>Likely Pathogenic</option>
                        <option>Pathogenic</option>
                        <option>Unclassified</option>
                      </Select>
                    </FieldRow>
                    <FieldRow stacked label="2nd variant: Phase" required empty={!probandDraft.compoundHetVariant.phase}>
                      <Select value={probandDraft.compoundHetVariant.phase} onChange={(e) => setGroupField("compoundHetVariant", "phase", e.target.value)}>
                        <option value="">Select...</option>
                        <option>Confirmed in trans</option>
                        <option>Assumed in trans</option>
                        <option>In cis</option>
                        <option>Unknown</option>
                      </Select>
                    </FieldRow>
                    <FieldNote>
                      Documentation only — it doesn&apos;t set CLN_AFF&apos;s &quot;Second variant (biallelic)&quot; category, which still
                      needs selecting separately.
                    </FieldNote>
                  </div>
                )}
              </ModalSection>

              {/* Sex and Age share a row; country names are long enough to
                  need the full width. */}
              <ModalSection tone="neutral" id="section-demographics" title="Demographics">
                <div className="grid grid-cols-2">
                  <FieldRow stacked label="Sex">
                    <Select value={probandDraft.sex} onChange={(e) => setField({ sex: e.target.value })}>
                      <option value="">Select...</option>
                      {PROBAND_SEX_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </Select>
                  </FieldRow>
                  <FieldRow stacked label="Age at observation">
                    <Select value={probandDraft.ageAtObservation} onChange={(e) => setField({ ageAtObservation: e.target.value })}>
                      <option value="">Select...</option>
                      {PROBAND_AGE_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </Select>
                  </FieldRow>
                </div>
                <FieldRow stacked label="Country of origin">
                  <Select value={probandDraft.countryOfOrigin} onChange={(e) => setField({ countryOfOrigin: e.target.value })}>
                    <option value="">Select...</option>
                    {PROBAND_COUNTRY_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </Select>
                </FieldRow>
              </ModalSection>
            </>
          )}
        </div>

        {/* Scoring column (blue, the app's color for anything that
            produces points) */}
        <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-3 [&>section:last-child]:mb-0">
          {!probandDraft.source ? (
            <div className="border border-dashed border-blue-300 rounded-md p-8 text-center text-xs text-gray-500 bg-white">
              Select a Source to begin scoring this observation.
            </div>
          ) : (
            <>
              <div className="flex items-baseline justify-between gap-3 flex-wrap mb-2.5">
                <h3 className="font-serif text-sm font-bold text-gray-800">{scopeLabel}</h3>
                {(recordContext.otherClnAff !== null || recordContext.otherLocPhe !== null) && (
                  <span className="text-[11px] text-gray-500">
                    Already on this record from {recordContext.otherCount} other observation{recordContext.otherCount === 1 ? "" : "s"}:
                    {recordContext.otherClnAff !== null && ` CLN_AFF ${formatSignedScore(recordContext.otherClnAff)}`}
                    {recordContext.otherClnAff !== null && recordContext.otherLocPhe !== null && " ·"}
                    {recordContext.otherLocPhe !== null && ` LOC_PHE ${formatSignedScore(recordContext.otherLocPhe)}`}
                  </span>
                )}
              </div>

              {probandScoringMode === "affected" && (
                <>
                  <ModalSectionGroupLabel>Case-level evidence (CLN)</ModalSectionGroupLabel>
                  <ModalSection
                    id="section-cln-aff"
                    title={
                      <span className="inline-flex items-center gap-1.5">
                        Affected Proband (CLN_AFF)
                        <HelpTip label="CLN_AFF guidance">
                          Score each unrelated proband here. Affected family members of this proband belong under segregation (LOC_SEG), not
                          as separate CLN_AFF probands. If the phenotyping data are doubtful, use this evidence with caution, or not at all
                          (Supplement 4).
                        </HelpTip>
                      </span>
                    }
                    badge={badge("CLN_AFF")}
                  >
                    {!tableLabel && (
                      <FieldNote tone="warning">
                        Supplement 4 has no CLN_AFF table for {modeOfInheritance || "this Mode of Inheritance"}, so this proband reads Not
                        Evaluated. Use the ND/NA override on the Clinical and Locus tab if needed.
                      </FieldNote>
                    )}
                    {/* The record-level exon question, shared with the
                        Clinical and Locus tab and Predicted Effect. Asked here
                        because an affected proband is when Clinical first
                        needs it: both badges read Not Evaluated until it's
                        answered. */}
                    <div className={`border rounded-md bg-white ${!exonPresence ? "border-amber-300" : "border-blue-200"}`}>
                      <ExonPresenceField
                        value={exonPresence}
                        setOn={exonPresenceSetOn}
                        onChange={(value) => dispatch(setExonPresence({ value: value as ExonPresence, tabLabel: TAB_LABEL }))}
                        thisTab={TAB_LABEL}
                        options={EXON_PRESENCE_OPTIONS}
                        effect={`Scales this proband's CLN_AFF and CLN_DNV: full points for All, halved for Most, Not Evaluated for Few${exonPresence ? "" : " and until answered"} (Supplement 4).`}
                      />
                    </div>
                    {isMitochondrial && (
                      <FieldNote tone="warning">
                        Mitochondrial: scored with Table 1. Before assigning points, consider whether heteroplasmy levels are consistent with
                        the tissue type and phenotype severity (Supplement 4).
                      </FieldNote>
                    )}
                    <FieldRow
                      label={
                        <span className="inline-flex items-center gap-1.5">
                          Phenotype Consistency
                          <HelpTip label="Phenotype consistency guidance">
                            <span className="block mb-1">
                              <b>Specific</b>: meets clinical diagnostic criteria for age and sex, and the features aren&apos;t commonly seen
                              (e.g. NF1). <b>Consistent</b>: consistent with the MDE but not meeting diagnostic criteria, or not specific to
                              one MDE (e.g. hearing loss, cancer).
                            </span>
                            <span className="block mb-1">
                              Ascertainment bias: phenotype-driven ascertainment under-represents unaffected carriers; genotype-driven
                              ascertainment over-represents them; case reports favour exceptions. Prefer large, systematically ascertained
                              series.
                            </span>
                            <span className="block">
                              Lynch syndrome genes: an MSI/BRAF-negative tumour can move &quot;consistent&quot; to &quot;specific&quot;. Avoid
                              using LOH unless it is focal to this gene and other somatic variants or methylation silencing have been
                              excluded.
                            </span>
                          </HelpTip>
                        </span>
                      }
                      required
                      empty={!clnAff.phenotypicSpecificity}
                    >
                      <Select value={clnAff.phenotypicSpecificity} onChange={(e) => setGroupField("clnAff", "phenotypicSpecificity", e.target.value)}>
                        <option value="">Select...</option>
                        <option>Specific for MDE</option>
                        <option>Consistent with MDE</option>
                        <option>Not consistent</option>
                      </Select>
                    </FieldRow>
                    <FieldRow label="Testing Relevance" required empty={!clnAff.testingRelevance}>
                      <Select value={clnAff.testingRelevance} onChange={(e) => setGroupField("clnAff", "testingRelevance", e.target.value)}>
                        <option value="">Select...</option>
                        <option>All relevant genes for MDE were tested</option>
                        <option>Not all relevant genes for disorder tested OR High number of unexplained cases</option>
                      </Select>
                    </FieldRow>
                    <FieldRow label="Non-Genetic Etiology Assessment">
                      <Select value={clnAff.nonGeneticEtiology} onChange={(e) => setGroupField("clnAff", "nonGeneticEtiology", e.target.value)}>
                        <option value="">Select...</option>
                        {/* The labels spell out what is unlikely; the stored
                            values stay "Unlikely" and "Cannot be excluded",
                            which lib/scoring.ts compares against. */}
                        <option value="Unlikely">Non-genetic etiology unlikely</option>
                        <option value="Cannot be excluded">Non-genetic etiology cannot be excluded</option>
                      </Select>
                    </FieldRow>
                    <FieldRow label="Variants of interest" required empty={!clnAff.variantsOfInterest}>
                      <Select value={clnAff.variantsOfInterest} onChange={(e) => setGroupField("clnAff", "variantsOfInterest", e.target.value)}>
                        <option value="">Select...</option>
                        <option>No additional variants of interest identified</option>
                        <option>Additional plausible VUS identified</option>
                        <option value={CLN_AFF_PLP_EXPLAINS_VALUE}>{clnAffPlpExplainsLabel(tableLabel)}</option>
                      </Select>
                    </FieldRow>
                    {tableLabel === "biallelic" && (
                      <>
                        <FieldRow label="Second variant (biallelic)" required empty={!clnAff.secondVariantCategory}>
                          <Select value={clnAff.secondVariantCategory} onChange={(e) => setGroupField("clnAff", "secondVariantCategory", e.target.value)}>
                            <option value="">Select...</option>
                            {CLN_AFF_SECOND_VARIANT_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </Select>
                        </FieldRow>
                        {CO_OCCURRENCE_CATEGORIES.includes(clnAff.secondVariantCategory) && (
                          <FieldRow label="gnomAD co-occurrence likelihood" required empty={!clnAff.coOccurrenceLikelihood}>
                            <Select value={clnAff.coOccurrenceLikelihood} onChange={(e) => setGroupField("clnAff", "coOccurrenceLikelihood", e.target.value)}>
                              <option value="">Select...</option>
                              {CLN_AFF_LIKELIHOOD_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </Select>
                          </FieldRow>
                        )}
                      </>
                    )}
                    {count > 1 && clnAffPerIndividual !== null && (
                      <FieldNote>
                        {formatSignedScore(clnAffPerIndividual)} per individual × {count} individuals ={" "}
                        <b>{formatSignedScore(clnAffPerIndividual * count)}</b>.
                      </FieldNote>
                    )}
                  </ModalSection>

                  <ModalSection id="section-cln-dnv" title="de novo (CLN_DNV)" badge={badge("CLN_DNV")}>
                    {!clnDnvApplicable(modeOfInheritance) && (
                      <FieldNote tone="warning">
                        De novo evidence is not used for mitochondrial inheritance (Supplement 4) — CLN_DNV is Not Applicable for this
                        record.
                      </FieldNote>
                    )}
                    <FieldRow
                      label={
                        <span className="inline-flex items-center gap-1.5">
                          de novo status
                          <HelpTip label="Mosaicism guidance">
                            Post-zygotic mosaic events count with the same weight, except: variants associated with clonal haematopoiesis
                            (CHIP); somatic variants in tumours (those are hotspot data under CLN_AFF); and possible revertant mutations,
                            which need caution. Limited to monogenic mosaic disease entities (e.g. AKT1-related Proteus syndrome).
                          </HelpTip>
                        </span>
                      }
                    >
                      <Select value={clnDnv.deNovoStatus} onChange={(e) => setGroupField("clnDnv", "deNovoStatus", e.target.value)}>
                        <option value="">Select...</option>
                        <option>Is de novo</option>
                        <option>Not de novo</option>
                        <option>Unknown</option>
                      </Select>
                    </FieldRow>
                    {clnDnv.deNovoStatus === "Is de novo" && (
                      <>
                        <FieldRow label="Parental confirmation" required empty={!clnDnv.parentalConfirmation}>
                          <Select value={clnDnv.parentalConfirmation} onChange={(e) => setGroupField("clnDnv", "parentalConfirmation", e.target.value)}>
                            <option value="">Select...</option>
                            <option>Confirmed</option>
                            <option>Not confirmed</option>
                          </Select>
                        </FieldRow>
                        <FieldNote className="!pt-0">
                          Confirmed: both parents unaffected, tested negative for the VBC, and shown to be the biological parents. Not
                          confirmed: both unaffected and tested negative, but parentage not tested. Parents who weren&apos;t genotyped
                          don&apos;t count as either — no de novo evidence applies.
                        </FieldNote>
                        <FieldRow label="Variant location" required empty={!clnDnv.region}>
                          <Select value={clnDnv.region} onChange={(e) => setGroupField("clnDnv", "region", e.target.value)}>
                            <option value="">Select...</option>
                            {CLN_DNV_REGION_OPTIONS.map((o) => (
                              <option key={o.value} value={o.value}>
                                {o.label}
                              </option>
                            ))}
                          </Select>
                        </FieldRow>
                        {clnDnvNeedsRate({ modeOfInheritance, sex: probandDraft.sex, parentalConfirmation: clnDnv.parentalConfirmation, region: clnDnv.region }) && (
                          <FieldRow label="Overall rate of de novo for this MDE" required empty={!clnDnv.deNovoRate}>
                            <Select value={clnDnv.deNovoRate} onChange={(e) => setGroupField("clnDnv", "deNovoRate", e.target.value)}>
                              <option value="">Select...</option>
                              {CLN_DNV_RATE_OPTIONS.map((o) => (
                                <option key={o.value} value={o.value}>
                                  {o.label}
                                </option>
                              ))}
                            </Select>
                          </FieldRow>
                        )}
                        {clnDnv.parentalConfirmation === "Not confirmed" && clnDnv.region === "coding" && modeOfInheritance.startsWith("Autosomal recessive") && (
                          <FieldNote tone="warning">No points for unconfirmed parentage under recessive inheritance (Supplement 4).</FieldNote>
                        )}
                        {clnDnv.parentalConfirmation === "Not confirmed" &&
                          clnDnv.region === "coding" &&
                          modeOfInheritance.startsWith("X-linked recessive") &&
                          probandDraft.sex !== "Male" && (
                            <FieldNote tone="warning">Under X-linked recessive inheritance, unconfirmed parentage only scores for males (Supplement 4).</FieldNote>
                          )}
                        {clnAffPerIndividual !== null && clnAffPerIndividual <= 0 && (
                          <FieldNote tone="warning">
                            This proband&apos;s CLN_AFF score isn&apos;t positive, so no de novo points apply — Supplement 4 only adds de novo
                            weight to probands with positive scoring under Tables 1/2.
                          </FieldNote>
                        )}
                        <FieldNote>
                          {!clnAff.phenotypicSpecificity
                            ? "Select a Phenotype Consistency value in CLN_AFF above before de novo points can be determined."
                            : clnAff.phenotypicSpecificity === "Not consistent"
                              ? "CLN_AFF phenotype is Not Consistent — no de novo evidence points apply."
                              : `Using ${clnAff.phenotypicSpecificity === "Specific for MDE" ? "the Specific" : "the Consistent"} phenotype category from CLN_AFF above.`}
                        </FieldNote>
                      </>
                    )}
                  </ModalSection>

                  <ModalSectionGroupLabel>Locus evidence (LOC)</ModalSectionGroupLabel>
                  <ModalSection id="section-loc-phe" title="Specific Phenotype (LOC_PHE)" badge={badge("LOC_PHE")}>
                    <FieldRow label="Diagnostic yield / phenotype specificity data" required empty={!probandDraft.locPhe.vbcEligible}>
                      <Select value={probandDraft.locPhe.vbcEligible} onChange={(e) => setGroupField("locPhe", "vbcEligible", e.target.value)}>
                        <option value="">Select...</option>
                        {LOC_PHE_ELIGIBILITY_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </Select>
                    </FieldRow>
                    {probandDraft.locPhe.vbcEligible === "yes" && (
                      <FieldRow label="Diagnostic yield">
                        <Select value={probandDraft.locPhe.diagnosticYield} onChange={(e) => setGroupField("locPhe", "diagnosticYield", e.target.value)}>
                          <option value="">Select...</option>
                          {LOC_PHE_YIELD_BINS.map((b) => (
                            <option key={b.value} value={b.value}>
                              {b.value}
                            </option>
                          ))}
                        </Select>
                      </FieldRow>
                    )}
                    <FieldNote>
                      Locus-level evidence (Supplement 5) — only the single most-informative affected proband&apos;s value counts toward
                      the variant, not a sum. Zeroed out if a non-segregation is confirmed in any proband&apos;s LOC_SEG entries.
                    </FieldNote>
                  </ModalSection>

                  <ModalSection id="section-loc-seg" title="Co-Segregation (LOC_SEG)" badge={badge("LOC_SEG")}>
                    {!locSegMoiBucket(modeOfInheritance) ? (
                      <FieldNote tone="warning">
                        Figure 2 doesn&apos;t give a segregation heuristic for the current Mode of Inheritance — no LOC_SEG score can be
                        computed.
                      </FieldNote>
                    ) : (
                      <>
                        <FieldNote className="!pb-0">
                          Assumes locus heterogeneity (or homogeneity without high diagnostic yield) and a very low/zero phenocopy rate for
                          this MDE (Figure 2) — a gene/locus-level judgment not separately tracked in this prototype yet.
                        </FieldNote>
                        {recordContext.locPheWithDraft === LOC_PHE_TOP_BIN.points && (
                          <FieldNote tone="warning" className="!pt-1 !pb-0">
                            LOC_PHE is already at {formatSignedScore(LOC_PHE_TOP_BIN.points)} for this variant (diagnostic yield {LOC_PHE_TOP_BIN.value}) — per Supplement 5, once phenotype
                            specificity this strongly implicates the locus, further co-segregation may not add pathogenicity evidence
                            beyond that.
                          </FieldNote>
                        )}
                        <div className="px-3 pt-2 space-y-2">
                          {observations.map((entry) => (
                            <SegregationObservationRow
                              key={entry.id}
                              entry={entry}
                              modeOfInheritance={modeOfInheritance}
                              onRemove={() => setObservations(observations.filter((o) => o.id !== entry.id))}
                              onUpdate={(next) => setObservations(observations.map((o) => (o.id === entry.id ? next : o)))}
                            />
                          ))}
                          {observations.length === 0 && (
                            <p className="text-xs text-gray-500 italic">No segregation observations entered for this proband&apos;s family yet.</p>
                          )}
                        </div>
                        <div className="px-3 py-2">
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-1.5"
                            onClick={() =>
                              setObservations([
                                ...observations,
                                { id: `locseg-${nanoid()}`, label: "", optionValue: "", penetranceNearComplete: "", phaseEstablished: "", nonSegregationConfirmed: "" },
                              ])
                            }
                          >
                            <Plus className="h-3.5 w-3.5" /> Add segregation observation
                          </Button>
                        </div>
                      </>
                    )}
                  </ModalSection>
                </>
              )}

              {(probandScoringMode === "unaffected" || probandScoringMode === "alternative") && (
                <ModalSectionGroupLabel>Case-level evidence (CLN)</ModalSectionGroupLabel>
              )}
              {probandScoringMode === "unaffected" && (
                <ModalSection id="section-cln-uaf" title="Unaffected Proband (CLN_UAF)" badge={badge("CLN_UAF")}>
                  <FieldRow label="Phenotypic penetrance" required empty={!clnUaf.phenotypicPenetrance}>
                    <Select value={clnUaf.phenotypicPenetrance} onChange={(e) => setGroupField("clnUaf", "phenotypicPenetrance", e.target.value)}>
                      <option value="">Select...</option>
                      <option>Age-matched penetrance of MDE is near 100%</option>
                      <option>Age-matched penetrance of MDE is 80–100%</option>
                      <option>Age-matched penetrance of MDE is {"<80%"}</option>
                      <option>Penetrance not established / unknown</option>
                    </Select>
                  </FieldRow>
                  {!clnUafMoiBucket(modeOfInheritance) && (
                    <FieldNote tone="warning">
                      Supplement 4 Table 5 has no column for {modeOfInheritance || "this Mode of Inheritance"}, so this observation reads Not
                      Evaluated.
                    </FieldNote>
                  )}
                  {clnUafNeedsAgeCheck(clnUaf.phenotypicPenetrance) && (
                    <FieldRow
                      label={
                        <span className="inline-flex items-center gap-1.5">
                          Individual is within the age range of the penetrance estimate
                          <HelpTip label="Age range guidance">
                            The unaffected individual must be in the age range the penetrance estimate refers to. Supplement 4&apos;s
                            example: if penetrance is 80% by age 50 and the individual is 40, no points apply. Individuals from population
                            datasets (&quot;assumed healthy&quot;, e.g. gnomAD) don&apos;t belong here — they&apos;re covered by POP_FRQ and
                            POP_HMZ.
                          </HelpTip>
                        </span>
                      }
                      required
                      empty={!clnUaf.withinPenetranceAgeRange}
                    >
                      <Select value={clnUaf.withinPenetranceAgeRange} onChange={(e) => setGroupField("clnUaf", "withinPenetranceAgeRange", e.target.value)}>
                        <option value="">Select...</option>
                        <option value="yes">Yes</option>
                        <option value="no">No — younger than the estimate&apos;s age range (no points)</option>
                      </Select>
                    </FieldRow>
                  )}
                  {clnUafMoiBucket(modeOfInheritance) === "recessive" &&
                    clnUaf.phenotypicPenetrance &&
                    clnUaf.phenotypicPenetrance !== "Penetrance not established / unknown" && (
                      <FieldRow label="Zygosity / second variant (recessive or X-linked)" required empty={!clnUaf.secondVariantCategory}>
                        <Select value={clnUaf.secondVariantCategory} onChange={(e) => setGroupField("clnUaf", "secondVariantCategory", e.target.value)}>
                          <option value="">Select...</option>
                          {CLN_UAF_SECOND_VARIANT_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </Select>
                      </FieldRow>
                    )}
                  <FieldNote>
                    Per Supplement 4, Table 5 — autosomal recessive and X-linked disorders score by the VBC&apos;s own zygosity or its
                    second-variant trans classification, not just penetrance; autosomal dominant and semidominant disorders use penetrance
                    alone.
                  </FieldNote>
                </ModalSection>
              )}

              {probandScoringMode === "alternative" && (
                <ModalSection id="section-cln-alt" title="Alternative Cause (CLN_ALT)" badge={badge("CLN_ALT")}>
                  {!altApplicable && (
                    <FieldNote tone="warning">
                      Alternative-cause evidence isn&apos;t used for autosomal recessive disease entities (Supplement 4), so this
                      observation doesn&apos;t count toward CLN_ALT for this record. Score it as affected or unaffected instead, from the
                      page menu, or remove it.
                    </FieldNote>
                  )}
                  <InfoButton title="CLN_ALT guidance">
                    <p>
                      <b>When it applies.</b> An individual affected with the MDE who also carries an alternative P/LP variant that can
                      account for the disease presentation contributes benign evidence toward the VBC. For many diseases this concept
                      won&apos;t apply.
                    </p>
                    <p>
                      <b>When it doesn&apos;t.</b> Not for an MDE with autosomal recessive inheritance, and not for an MDE in which affected
                      individuals can have multiple genetic contributions to disease presentation.
                    </p>
                    <p>
                      <b>Same gene.</b> If the alternative cause and the VBC are in the same gene, phasing is necessary. If they are in cis
                      and neither has been observed in isolation, assess the two variants as a haplotype.
                    </p>
                    <p>
                      <b>Points (Table 4).</b> 0.0 if the phenotype is more severe than expected, or the same severity expected when more
                      than one allele contributes. −0.5 if a more severe presentation would be expected with more than one allele and
                      isn&apos;t seen. −1.0 if the phenotype isn&apos;t consistent with an established recessive disease entity with
                      age-matched penetrance {">"}80% (same gene only).
                    </p>
                    <p>
                      <b>Semidominant genes.</b> Also usable where one P variant causes a dominant phenotype and a second in trans would
                      cause a severe biallelic one. Individuals unaffected for the biallelic phenotype can count even if affected for the
                      monoallelic one. Example: a BRCA2 VBC in someone with early-onset breast cancer who also carries a pathogenic BRCA2
                      variant confirmed in trans, but doesn&apos;t have Fanconi anemia, can be scored in the −1.0 &quot;not consistent with
                      established recessive disease entity&quot; category.
                    </p>
                  </InfoButton>
                  <FieldRow label="Alternative-cause variant location" required empty={!clnAlt.secondVariantGeneRelationship}>
                    <Select
                      value={clnAlt.secondVariantGeneRelationship}
                      onChange={(e) => setGroupField("clnAlt", "secondVariantGeneRelationship", e.target.value)}
                    >
                      <option value="">Select...</option>
                      {CLN_ALT_GENE_RELATIONSHIP_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </Select>
                  </FieldRow>
                  <FieldRow label="Phenotype severity" required empty={!clnAlt.severityCategory}>
                    <Select value={clnAlt.severityCategory} onChange={(e) => setGroupField("clnAlt", "severityCategory", e.target.value)}>
                      <option value="">Select...</option>
                      {CLN_ALT_SEVERITY_OPTIONS.filter((opt) => !opt.sameGeneOnly || clnAlt.secondVariantGeneRelationship === "same-gene").map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </Select>
                  </FieldRow>
                  {!clnAlt.secondVariantGeneRelationship && (
                    <FieldNote>
                      Select the alternative-cause variant&apos;s gene relationship above — the &quot;not consistent with established
                      recessive disease entity&quot; (−1.0) severity tier only appears once &quot;Same gene as VBC&quot; is selected, per
                      Supplement 4, Table 4.
                    </FieldNote>
                  )}
                </ModalSection>
              )}

              {/* The curator's own commentary on this observation, written
                  once the codes above have been worked through, so it sits
                  with the scoring. */}
              <ModalSectionGroupLabel>Notes</ModalSectionGroupLabel>
              <ModalSection id="section-comment" title="Comment">
                <FieldRow label="General Comment">
                  <TextArea
                    placeholder="Visible to any curator viewing this source in the Literature tab..."
                    value={probandDraft.generalComment}
                    onChange={(e) => setField({ generalComment: e.target.value })}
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
