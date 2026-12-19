// Case Information & Scored Cases (prototype components/ScoredCasesTable.jsx):
// one column per saved proband, plus the saved case-control study, with
// each CLN/LOC code's aggregate, per-observation scores and reasoning, the
// per-code Comment for Summary, and the case details. Reads the clinical
// slice and store/selectors/clinical.ts directly; per-observation scores
// come from lib/scoring.ts.
import { Fragment, useState } from "react";
import { AlertTriangle, ChevronDown, MessageSquare, Pencil } from "lucide-react";
import { CLINICAL_COMMENT_CODES, type ClinicalCommentCode, type CodeOverrideStatus, type ProbandRecord } from "../lib/curationDocument";
import {
  CASE_ROW_META,
  CASE_ROW_ORDER,
  CLN_AFF_PRACTICAL_CAP,
  caseReasoningFor,
  caseRowPlan,
  caseScoreFor,
  needsMoiReview,
  type CaseRowCode,
  type CellPlan,
} from "../lib/scoring";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import {
  selectClinicalCommentableCodes,
  selectClinicalForcedNAReasons,
  selectClinicalScores,
  selectClnContext,
  selectSavedProbands,
} from "../store/selectors/clinical";
import { caseControlMakesNA } from "../store/selectors/forcedNA";
import {
  openCaseControlForm,
  openProbandForEdit,
  selectCodeComments,
  selectEvidenceOverrides,
  setClinicalCodeComment,
  setEvidenceOverrideStatus,
} from "../store/slices/clinical";
import { selectDiseaseTerm, selectModeOfInheritance } from "../store/slices/record";
import { Disclosure } from "./ui/Disclosure";
import { CodeStatusBadge, CodeStatusSelect } from "./ui/ScoreBadge";
import { MiniScoreBadge } from "./ui/StatusPill";

// The codes whose Aggregate cell offers the curator's ND/NA choice (the
// prototype's pilot of app-wide overrides).
const OVERRIDABLE_CODES: readonly CaseRowCode[] = ["CLN_AFF", "LOC_PHE"];

// The rows a cohort-level study fills: CLN_CCS and the de novo cases found
// in the cohort (CLN_DNV). The rest don't apply to it: it has no
// individual affected, unaffected or alternative-cause status, and no
// per-individual phenotype or segregation data.
function caseControlRow(code: CaseRowCode): "CLN_CCS" | "CLN_DNV" | null {
  return code === "CLN_CCS" || code === "CLN_DNV" ? code : null;
}

function isCommentCode(code: CaseRowCode): code is CaseRowCode & ClinicalCommentCode {
  return (CLINICAL_COMMENT_CODES as readonly string[]).includes(code);
}

// Case details only an individual proband has, so the case-control
// column is always blank here.
const CASE_INFO_ROWS: { label: string; get: (p: ProbandRecord) => string }[] = [
  {
    label: "Source detail",
    get: (p) => {
      const d = p.sourceDetail;
      if (p.source === "PMID") return d.pmid ? `ID ${d.pmid}` : "";
      if (p.source === "Clinical Lab" || p.source === "Clinic" || p.source === "Research Lab") return d.labName;
      if (p.source.startsWith("Database")) return d.databaseName;
      if (p.source === "Other") return d.otherDescription;
      return "";
    },
  },
  { label: "Phenotypic features associated with proband(s) (HPO)", get: (p) => p.hpoTags.join(", ") },
  { label: "Free text description of disease", get: (p) => p.freeTextPheno },
  { label: "Zygosity of variant in proband", get: (p) => p.zygosity },
  {
    label: "2nd variant (if compound het)",
    get: (p) =>
      p.zygosity === "Compound heterozygous"
        ? `${p.compoundHetVariant.alleleRegistryId || "—"} — ${p.compoundHetVariant.classification || "not yet selected"}, ${p.compoundHetVariant.phase || "phase not yet selected"}`
        : "",
  },
  { label: "Proband sex", get: (p) => p.sex },
  { label: "Age at observation", get: (p) => p.ageAtObservation },
  { label: "Country of origin", get: (p) => p.countryOfOrigin },
  { label: "de novo status", get: (p) => (p.scoringMode === "affected" ? `${p.clnDnv.deNovoStatus} / ${p.clnDnv.parentalConfirmation}` : "") },
  { label: "Number of probands", get: (p) => (p.multipleProbandsEnabled && p.numberOfProbands ? p.numberOfProbands : "") },
];

// A full-width row: a section divider, optionally a collapse toggle.
function SectionDividerRow({ colSpan, label, collapsible, open, onToggle }: {
  colSpan: number;
  label: string;
  collapsible?: boolean;
  open?: boolean;
  onToggle?: () => void;
}) {
  return (
    <tr className="bg-blue-50/70 border-b border-blue-100">
      <td colSpan={colSpan} className="px-3 py-1.5 sticky left-0 bg-blue-50/70">
        {collapsible ? (
          <button className="flex items-center gap-1.5 text-xs font-semibold text-blue-700 uppercase tracking-wide" onClick={onToggle}>
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
            {label} {open ? "(click to hide)" : "(click to show)"}
          </button>
        ) : (
          <span className="text-xs font-semibold text-blue-700 uppercase tracking-wide">{label}</span>
        )}
      </td>
    </tr>
  );
}

function ScoreWithReasoning({ score, reasoning }: { score: number; reasoning: string[] }) {
  return (
    <div className="flex gap-3">
      <div className="flex-none w-14">
        <MiniScoreBadge code="" value={score} />
      </div>
      <ul className="text-xs text-gray-700 list-disc pl-4 space-y-0.5">
        {reasoning.map((line, li) => (
          <li key={li}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

export function ScoredCasesTable() {
  const dispatch = useAppDispatch();
  const probands = useAppSelector(selectSavedProbands);
  const modeOfInheritance = useAppSelector(selectModeOfInheritance).value;
  const diseaseTerm = useAppSelector(selectDiseaseTerm);
  const clnContext = useAppSelector(selectClnContext);
  const scores = useAppSelector(selectClinicalScores);
  const forcedNAReasons = useAppSelector(selectClinicalForcedNAReasons);
  const commentable = useAppSelector(selectClinicalCommentableCodes);
  const codeComments = useAppSelector(selectCodeComments);
  const overrides = useAppSelector(selectEvidenceOverrides);
  const [showCaseInfo, setShowCaseInfo] = useState(true);
  const [openComments, setOpenComments] = useState<Set<string>>(new Set());

  const toggleComment = (code: string) => {
    setOpenComments((s) => {
      const next = new Set(s);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const { caseControlObservation, hasCaseControlData, raw } = scores;
  const overrideStatus = (code: string): CodeOverrideStatus => overrides[code] ?? "score";
  const observationCount = probands.length + (caseControlObservation ? 1 : 0);
  // Label + Aggregate + two columns per source.
  const totalCols = 2 + probands.length * 2 + (caseControlObservation ? 2 : 0);

  // Whether the Aggregate cell has data behind it, as opposed to nothing
  // observed (both "Not Evaluated"; "N/A" is for a code that can't apply).
  const aggregateHasData = (code: CaseRowCode): boolean => {
    switch (code) {
      case "CLN_UAF":
        return probands.some((p) => p.scoringMode === "unaffected");
      case "CLN_ALT":
        return probands.some((p) => p.scoringMode === "alternative");
      case "CLN_AFF":
      case "LOC_PHE":
        return probands.some((p) => p.scoringMode === "affected");
      case "LOC_SEG":
      case "LOC":
        return raw[code] !== null;
      case "CLN_CCS":
        return !!caseControlObservation;
      case "CLN_DNV":
        return probands.some((p) => p.scoringMode === "affected") || !!caseControlObservation;
    }
  };

  return (
    <Disclosure title="Case Information & Scored Cases" description={`${observationCount} saved observation${observationCount === 1 ? "" : "s"}`} defaultOpen={true}>
      <div className="mb-3 text-xs text-gray-700">
        <div><span className="font-semibold italic">Mode of inheritance</span> = {modeOfInheritance || "—"}</div>
        <div><span className="font-semibold italic">Disease</span> = {diseaseTerm || "—"}</div>
        {hasCaseControlData && (
          <div className="text-amber-700 text-xs mt-1">Case-control study in use — CLN_AFF / CLN_UAF / CLN_ALT are Not Applicable per Supplement 4.</div>
        )}
      </div>
      <div className="overflow-auto border border-gray-200 rounded-md max-h-[36rem]">
        <table className="text-xs border-collapse w-full">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              <th className="text-left px-3 py-2 font-semibold text-gray-700 sticky top-0 left-0 z-20 bg-gray-50 border-r border-gray-200">Field</th>
              <th className="text-right px-3 py-2 font-semibold text-gray-700 sticky top-0 z-10 border-r border-gray-200 bg-amber-50">Aggregate</th>
              {probands.map((p, i) => (
                <th key={p.id} className="text-left px-3 py-2 font-semibold text-gray-700 sticky top-0 z-10 bg-gray-50 border-r border-gray-200 whitespace-nowrap" colSpan={2}>
                  <div className="flex items-center gap-1.5">
                    <span>{p.label || `Proband ${i + 1}`}</span>
                    <button className="text-blue-600 hover:text-blue-800" title="Edit" onClick={() => dispatch(openProbandForEdit(p))}>
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="text-[10px] font-mono text-gray-500 normal-case">{p.source}</div>
                </th>
              ))}
              {caseControlObservation && (
                <th className="text-left px-3 py-2 font-semibold text-gray-700 sticky top-0 z-10 bg-gray-50 border-r border-gray-200 whitespace-nowrap" colSpan={2}>
                  <div className="flex items-center gap-1.5">
                    <span>{caseControlObservation.label || "Case-Control Study"}</span>
                    <button className="text-blue-600 hover:text-blue-800" title="Edit" onClick={() => dispatch(openCaseControlForm())}>
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="text-[10px] font-mono text-gray-500 normal-case">{caseControlObservation.source}</div>
                  <div className="text-[10px] font-mono text-gray-500 normal-case">
                    {caseControlObservation.caseCount || "—"} cases / {caseControlObservation.cohortSize || "—"} cohort
                  </div>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {/* Comment, top of table */}
            <tr className="border-b border-gray-200 bg-blue-50/30">
              <td className="px-3 py-2 sticky left-0 bg-blue-50/30 border-r border-gray-200 font-medium text-gray-700 whitespace-nowrap">Comment</td>
              <td className="px-3 py-2 text-right border-r border-gray-200 bg-amber-50/40"></td>
              {probands.map((p) => (
                <td key={p.id} colSpan={2} className="px-3 py-2 border-r border-gray-200 text-gray-700">{p.generalComment}</td>
              ))}
              {caseControlObservation && (
                <td colSpan={2} className="px-3 py-2 border-r border-gray-200 text-gray-700">{caseControlObservation.generalComment}</td>
              )}
            </tr>

            {/* Scored Cases (CLN / LOC codes) */}
            <SectionDividerRow colSpan={totalCols} label="Scored Cases (CLN / LOC)" />
            {CASE_ROW_ORDER.map((code) => {
              const meta = CASE_ROW_META[code];
              const codeIsNAInCaseControl = caseControlMakesNA(code, raw.CLN_CCS);
              // Forced NA by a derived rule (POP_FRQ, or the inheritance
              // exclusions): not the curator's to change, unlike the ND/NA
              // select, and shown with its reason.
              const naReason = forcedNAReasons[code];
              const aggregate = codeIsNAInCaseControl ? null : raw[code];
              const hasComment = isCommentCode(code) && commentable[code];
              const ccRow = caseControlRow(code);
              const ccScore = ccRow && caseControlObservation ? caseControlObservation.scores[ccRow] : null;
              return (
                <Fragment key={code}>
                  <tr className="border-b border-gray-100 align-top">
                    <td className="px-3 py-2 sticky left-0 bg-white border-r border-gray-200 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-semibold text-gray-800">{code}</span>
                        {hasComment && (
                          <button
                            className={`flex-none ${codeComments[code] ? "text-blue-600" : "text-gray-500 hover:text-blue-600"}`}
                            title={codeComments[code] ? "Edit comment for Summary" : "Add comment for Summary"}
                            onClick={() => toggleComment(code)}
                          >
                            <MessageSquare className="h-3.5 w-3.5" fill={codeComments[code] ? "currentColor" : "none"} />
                          </button>
                        )}
                      </div>
                      <div className="text-[11px] text-gray-500 italic">{meta.desc}</div>
                    </td>
                    <td className="px-3 py-2 text-right border-r border-gray-200 bg-amber-50/40 font-mono">
                      {codeIsNAInCaseControl ? (
                        <span className="text-gray-300 italic text-xs">N/A</span>
                      ) : naReason ? (
                        <span title={naReason} className="inline-flex flex-col items-end gap-1 whitespace-nowrap cursor-help">
                          <CodeStatusBadge code={code} status="na" rawValue={null} ready={true} />
                          <span className="text-[10px] text-amber-800 not-italic">{naReason.startsWith("POP_FRQ") ? "per POP_FRQ" : "per inheritance"}</span>
                        </span>
                      ) : OVERRIDABLE_CODES.includes(code) ? (
                        <div className="flex flex-col items-end gap-1 whitespace-nowrap">
                          <CodeStatusBadge code={code} status={overrideStatus(code)} rawValue={raw[code]} ready={true} />
                          <CodeStatusSelect
                            status={overrideStatus(code)}
                            onChange={(status) => dispatch(setEvidenceOverrideStatus({ code, status: status as CodeOverrideStatus }))}
                          />
                          {code === "CLN_AFF" && scores.clnAffIsCapped && (
                            <span className="text-[10px] text-amber-800" title="Supplement 4 recommends a practical cap of +10.0 points when there are large numbers of cases.">
                              capped at +{CLN_AFF_PRACTICAL_CAP.toFixed(1)}
                            </span>
                          )}
                        </div>
                      ) : aggregateHasData(code) && aggregate !== null ? (
                        aggregate.toFixed(1)
                      ) : (
                        <span className="text-gray-500 italic text-xs">Not Evaluated</span>
                      )}
                    </td>
                    {probands.map((p) => {
                      const plan: CellPlan = codeIsNAInCaseControl ? { type: "na" } : caseRowPlan(p.scoringMode ?? "")[code];
                      if (plan.type === "mergeSkip") return null;
                      if (plan.type === "na" || plan.type === "mergeStart") {
                        return <td key={p.id} colSpan={2} rowSpan={plan.span} className="px-3 py-2 border-r border-gray-200"></td>;
                      }
                      const needsReview = code === "CLN_AFF" && needsMoiReview(p, modeOfInheritance);
                      const score = needsReview ? null : caseScoreFor(code, p, modeOfInheritance, clnContext);
                      return (
                        <td key={p.id} colSpan={2} className="px-3 py-2 border-r border-gray-200">
                          {needsReview ? (
                            <div className="flex items-center gap-1.5 text-xs text-amber-700">
                              <AlertTriangle className="h-3.5 w-3.5 flex-none" />
                              Needs review — Mode of Inheritance changed since last saved
                            </div>
                          ) : (
                            score !== null && <ScoreWithReasoning score={score} reasoning={caseReasoningFor(code, p, modeOfInheritance, clnContext)} />
                          )}
                        </td>
                      );
                    })}
                    {caseControlObservation && (
                      <td colSpan={2} className="px-3 py-2 border-r border-gray-200">
                        {ccRow && ccScore !== null && <ScoreWithReasoning score={ccScore} reasoning={caseControlObservation.reasoning[ccRow]} />}
                      </td>
                    )}
                  </tr>
                  {hasComment && openComments.has(code) && (
                    <tr className="border-b border-gray-100 bg-blue-50/40">
                      <td colSpan={totalCols} className="px-3 py-2">
                        <label className="text-xs font-semibold text-gray-600 block mb-1">
                          Comment for Classification Summary{" "}
                          <span className="font-normal text-gray-500">({code} — flows through to the Classification Summary tab)</span>
                        </label>
                        <textarea
                          className="w-full border border-gray-300 rounded-md p-2 text-xs bg-white"
                          rows={2}
                          placeholder={`Summary of the ${code} assessment across every proband and/or the case-control study above...`}
                          value={codeComments[code]}
                          onChange={(e) => dispatch(setClinicalCodeComment({ code, value: e.target.value }))}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}

            {/* Case Information (collapsible) */}
            <SectionDividerRow colSpan={totalCols} label="Case Information" collapsible open={showCaseInfo} onToggle={() => setShowCaseInfo(!showCaseInfo)} />
            {showCaseInfo &&
              CASE_INFO_ROWS.map((row) => (
                <tr key={row.label} className="border-b border-gray-100">
                  <td className="px-3 py-2 sticky left-0 bg-white border-r border-gray-200 font-medium text-gray-700 whitespace-nowrap">{row.label}</td>
                  <td className="px-3 py-2 text-right border-r border-gray-200 bg-amber-50/40"></td>
                  {probands.map((p) => (
                    <td key={p.id} colSpan={2} className="px-3 py-2 border-r border-gray-200 text-gray-700">{row.get(p)}</td>
                  ))}
                  {caseControlObservation && <td colSpan={2} className="px-3 py-2 border-r border-gray-200"></td>}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-gray-500 italic mt-2">Case Information and Scored Cases shows one column per entry.</p>
    </Disclosure>
  );
}
