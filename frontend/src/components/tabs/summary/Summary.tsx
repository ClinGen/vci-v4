import { useState } from "react"
import { Check, ChevronDown } from "lucide-react"
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "../../ui/Card"
import { Button } from "../../ui/Button"
import { ScoreBadge, ResultBadge, CodeStatusBadge } from "../../ui/ScoreBadge"
import { CLASSIFICATION_TONES } from "../../../lib/scoring"
import { useAppDispatch, useAppSelector } from "../../../store/hooks"
import { selectCriteriaDoc, selectDiseaseTerm, selectModeOfInheritance, selectVariantHgvs } from "../../../store/slices/record"
import {
  editSummaryStatement,
  selectSummaryStatement,
  selectSummaryStatementSaved,
  setSummaryStatement,
  summaryStatementSaved,
} from "../../../store/slices/summary"
import { formatRecordTotal, selectRecordTotal } from "../../../store/selectors/classification"
import {
  SUMMARY_CODES,
  selectSummaryCodes,
  type SummaryCode,
  type SummaryCodeEntry,
  type SummaryScoreState,
} from "../../../store/selectors/summary"

// Category stripe: a thin colored left edge, the table's only grouping cue
// besides the divider between groups.
const CATEGORY_STRIPE: Record<string, string> = {
  POP: "border-l-blue-400",
  CLN: "border-l-blue-400",
  LOC: "border-l-blue-400",
  MIS: "border-l-amber-400",
  CDS: "border-l-amber-400",
  NUL: "border-l-amber-400",
  SPL: "border-l-amber-400",
  NCG: "border-l-gray-400",
  REG: "border-l-gray-400",
}

interface RowDisplay {
  desc: string
  group: string
  // NCG_ and REG_: no scoring yet.
  gray?: boolean
}

// Each code's description and group (SummarySection.jsx SUMMARY_ROWS). The
// order comes from SUMMARY_CODES. The prototype also keeps each code's
// caps and workflow name there, unrendered; they're left out here.
const ROW_DISPLAY: Record<SummaryCode, RowDisplay> = {
  POP_FRQ: { desc: "Population frequency", group: "POP" },
  POP_HMZ: { desc: "Hom/Hemi observations", group: "POP" },
  CLN_UAF: { desc: "Unaffecteds", group: "CLN" },
  CLN_ALT: { desc: "Alternate cause", group: "CLN" },
  CLN_AFF: { desc: "Affected observations", group: "CLN" },
  CLN_DNV: { desc: "de novo occurrence", group: "CLN" },
  CLN_CCS: { desc: "Case-control studies", group: "CLN" },
  LOC_PHE: { desc: "Specific phenotype", group: "LOC" },
  LOC_SEG: { desc: "Co-segregation", group: "LOC" },
  LOC: { desc: "Combined locus evidence", group: "LOC" },
  MIS_PRD: { desc: "Prediction for single amino acid change", group: "MIS" },
  MIS_FXN: { desc: "Functional assessment", group: "MIS" },
  MIS_INF: { desc: "Informative variants", group: "MIS" },
  CDS_PRD: { desc: "Prediction for alteration/truncation", group: "CDS" },
  CDS_FXN: { desc: "Functional assessment", group: "CDS" },
  CDS_INF: { desc: "Informative variants", group: "CDS" },
  NUL_PRD: { desc: "Prediction for absent protein", group: "NUL" },
  NUL_FXN: { desc: "Functional assessment", group: "NUL" },
  NUL_INF: { desc: "Informative variants", group: "NUL" },
  SPL_PRD: { desc: "Prediction for alteration to splicing", group: "SPL" },
  SPL_SPA: { desc: "Observation of alteration to splicing", group: "SPL" },
  SPL_FXN: { desc: "Functional assessment", group: "SPL" },
  SPL_INF: { desc: "Informative variants", group: "SPL" },
  NCG_PRD: { desc: "Prediction for effect on function", group: "NCG", gray: true },
  NCG_FXN: { desc: "Functional assessment", group: "NCG", gray: true },
  NCG_INF: { desc: "Informative variants", group: "NCG", gray: true },
  REG_PRD: { desc: "Prediction for effect on expression", group: "REG", gray: true },
  REG_FXN: { desc: "Functional assessment", group: "REG", gray: true },
  REG_INF: { desc: "Informative variants", group: "REG", gray: true },
}

type SummaryRow = RowDisplay & SummaryCodeEntry & { code: SummaryCode }

const NO_CLASSIFICATION_TONE = { bg: "bg-gray-100", text: "text-gray-500", divider: "border-gray-400/20" }

function renderScoreBadge(state: SummaryScoreState, code: string) {
  if (state.type === "score") return <ScoreBadge code="" value={state.value} />
  if (state.type === "nd" || state.type === "na") {
    return <CodeStatusBadge code={code} status={state.type} rawValue={null} ready={true} />
  }
  return <ResultBadge code="" />
}

function SummaryTable({ rowsToRender, hiddenCount, showAll, setShowAll }: {
  rowsToRender: SummaryRow[]
  hiddenCount: number
  showAll: boolean
  setShowAll: (v: boolean) => void
}) {
  return (
    <Card tone="reference">
      <CardHeader><CardTitle>Code Summary</CardTitle><CardDescription>Full evidence-code framework, with workflow scores populated from what's been entered elsewhere in this record</CardDescription></CardHeader>
      <CardContent>
        {rowsToRender.length > 0 ? (
          <div className="overflow-x-auto border border-gray-200 rounded-md">
            <table className="text-xs border-collapse w-full">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="px-3 py-2 text-left font-semibold text-gray-700 border-r border-gray-200">Code</th>
                  <th className="px-3 py-2 text-center font-semibold text-gray-700 bg-amber-50">Workflow Score</th>
                </tr>
              </thead>
              <tbody>
                {rowsToRender.map((row, i) => {
                  const isNewGroup = i > 0 && rowsToRender[i - 1].group !== row.group
                  return (
                    <tr key={row.code} className={`border-b border-gray-100 ${row.gray ? "bg-gray-100/60" : ""} ${isNewGroup ? "border-t-2 border-t-gray-300" : ""}`}>
                      <td className={`px-3 py-2 border-r border-gray-200 border-l-4 ${CATEGORY_STRIPE[row.group] || "border-l-transparent"}`}>
                        <b className={row.gray ? "text-gray-500" : ""}>{row.code}</b>
                        <div className="italic text-gray-600">{row.desc}</div>
                        {row.comment && (
                          <div className="text-xs text-blue-700 mt-1">
                            <span className="font-semibold">Comment:</span> {row.comment}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-center">{renderScoreBadge(row.state, row.code)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="border border-dashed border-gray-300 rounded-md p-4 text-center text-xs text-gray-500 italic">
            No codes have a live score yet in this record.
          </div>
        )}
        {hiddenCount > 0 && (
          <button
            className="flex items-center gap-1.5 text-xs font-medium text-blue-700 mt-2"
            onClick={() => setShowAll(!showAll)}
          >
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showAll ? "rotate-180" : ""}`} />
            {showAll ? "Hide" : "Show"} {hiddenCount} Not Applicable / Not Evaluated code{hiddenCount === 1 ? "" : "s"}
          </button>
        )}
        <div className="flex items-center gap-4 text-xs text-gray-500 mt-3">
          <span className="flex items-center gap-1.5"><span className="inline-block w-2 h-3.5 rounded-sm bg-blue-400" /> Human Observational Data</span>
          <span className="flex items-center gap-1.5"><span className="inline-block w-2 h-3.5 rounded-sm bg-amber-400" /> Predicted/Functional Data</span>
          <span className="flex items-center gap-1.5"><span className="inline-block w-2 h-3.5 rounded-sm bg-gray-400" /> Not yet scored (NCG/REG)</span>
        </div>
        <p className="text-xs text-gray-500 italic mt-3">
          Reference list per the SVCv4.0 evidence-code framework. Only codes with a live workflow score show by
          default — Not Applicable and Not Evaluated codes are tucked behind the toggle above so this stays
          scannable as the record fills in. Curator comments (POP_FRQ, POP_HMZ, the active Predicted
          Effect/Functional/Informative Variants codes, and CLN_UAF/CLN_ALT/CLN_AFF/CLN_DNV/LOC_PHE/LOC_SEG,
          entered per-code in the Clinical and Locus tab) show under the code when present. CLN_AFF, CLN_DNV,
          LOC_PHE, LOC_SEG, NCG, and REG have no scoring logic built yet, so they'll always show as Not
          Applicable/Not Evaluated here regardless of whether a comment is present. Evidence-code/concept/
          category caps and per-code workflow names are tracked internally but not shown here to keep this
          list scannable.
        </p>
      </CardContent>
    </Card>
  )
}

export default function Summary() {
  // Show/hide is a view preference, so it stays local to the tab.
  const [showAll, setShowAll] = useState(false)
  const dispatch = useAppDispatch()
  const summaryStatement = useAppSelector(selectSummaryStatement)
  const statementSaved = useAppSelector(selectSummaryStatementSaved)

  // The record total from published section scores, as in the header pill
  // (but shown before any section is marked complete). When Population was
  // saved with POP_FRQ classifying the variant alone, it's Population's
  // score alone (VAS:1780-1785).
  const { classification, total: totalScore, anyScored, classifiesAlone } = useAppSelector(selectRecordTotal)
  const codes = useAppSelector(selectSummaryCodes)
  const variantHgvs = useAppSelector(selectVariantHgvs)
  const diseaseTerm = useAppSelector(selectDiseaseTerm)
  const modeOfInheritance = useAppSelector(selectModeOfInheritance).value
  const criteriaDoc = useAppSelector(selectCriteriaDoc)

  const tone = (classification && CLASSIFICATION_TONES[classification]) || NO_CLASSIFICATION_TONE

  // Only codes with a live score show until the curator asks for the rest.
  const rowsWithState = SUMMARY_CODES.map((code): SummaryRow => ({ code, ...ROW_DISPLAY[code], ...codes[code] }))
  const scoredRows = rowsWithState.filter((r) => r.state.type === "score")
  const hiddenCount = rowsWithState.length - scoredRows.length
  const rowsToRender = showAll ? rowsWithState : scoredRows

  return (
    <>
      <div className={`rounded-lg border border-gray-200 mb-4 overflow-hidden ${tone.bg}`}>
        <div className="p-4 flex items-center justify-between">
          <div>
            <div className={`text-xs font-semibold uppercase tracking-wide ${tone.text} opacity-70`}>Classification</div>
            <div className={`text-xl font-serif font-bold ${tone.text}`}>{classification || "Not yet determined"}</div>
          </div>
          <div className="text-right">
            <div className={`text-xs font-semibold uppercase tracking-wide ${tone.text} opacity-70`}>Score</div>
            <div className={`text-xl font-mono font-bold ${tone.text}`}>{anyScored ? formatRecordTotal(totalScore) : "—"}</div>
          </div>
        </div>
        <div className={`grid grid-cols-2 md:grid-cols-4 gap-4 p-4 pt-3 border-t ${tone.divider} text-xs`}>
          <div>
            <div className={`text-xs font-semibold uppercase tracking-wide ${tone.text} opacity-70`}>Variant (HGVS)</div>
            <div className={`font-mono ${tone.text} break-words`}>{variantHgvs || "—"}</div>
          </div>
          <div>
            <div className={`text-xs font-semibold uppercase tracking-wide ${tone.text} opacity-70`}>Disease (MONDO)</div>
            <div className={`${tone.text} break-words`}>{diseaseTerm || "—"}</div>
          </div>
          <div>
            <div className={`text-xs font-semibold uppercase tracking-wide ${tone.text} opacity-70`}>Mode of Inheritance</div>
            <div className={`${tone.text} break-words`}>{modeOfInheritance || "—"}</div>
          </div>
          <div>
            <div className={`text-xs font-semibold uppercase tracking-wide ${tone.text} opacity-70`}>Criteria Specifications</div>
            <div className={`${tone.text} break-words`}>{criteriaDoc || "—"}</div>
          </div>
        </div>
      </div>
      {/* Figure 1's "No" branch, said at the top of the page whose total it
          changes: otherwise a Benign result with every non-POP row reading
          NA looks like a bug. */}
      {classifiesAlone && (
        <div className="mb-4 px-3 py-2.5 bg-amber-50 border border-amber-200 rounded-md">
          <p className="text-amber-800 text-xs">
            Classified on POP_FRQ alone: the variant scored POP_FRQ −6.0 (≥15× DAFT) and the
            curator recorded no P/LP classification by another source. Per Supplement 3 Figure 1, all other criteria
            are Not Applicable, so evidence saved on other tabs isn&apos;t counted in this total.
          </p>
        </div>
      )}
      <p className="text-xs text-gray-500 italic mb-4">
        Based on Population, Clinical (Unaffected / Alternate Cause / Case-Control), and Predicted Effect scores
        currently wired up. CLN_AFF, CLN_DNV, LOC_PHE, and LOC_SEG aren't included yet since they have no scoring
        logic built. Uncertain Significance sub-tiers (Low/Mid/High) aren't reported yet either.
      </p>

      <Card tone="reference" className="mb-6">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Summary Statement</CardTitle>
              <CardDescription>
                Free text for now — eventually this should pull in and assemble the reasoning already entered
                throughout this record (case descriptions, functional assessments, segregation notes, etc.) rather
                than requiring a second write-up here.
              </CardDescription>
            </div>
            {statementSaved && (
              <span className="inline-flex items-center gap-1 text-xs text-green-700 font-medium flex-none">
                <Check className="h-3.5 w-3.5" /> Saved
              </span>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <textarea
            className="w-full border rounded-md p-3 text-xs min-h-[140px] disabled:bg-gray-50 disabled:text-gray-500"
            placeholder="e.g. This variant was identified in 3 unrelated probands with a phenotype specific for Li-Fraumeni syndrome, including one confirmed de novo occurrence. Population frequency data and predicted effect are both consistent with pathogenicity..."
            value={summaryStatement}
            disabled={statementSaved}
            onChange={(e) => dispatch(setSummaryStatement(e.target.value))}
          />
          <div className="flex justify-end mt-3">
            {!statementSaved ? (
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5 border-green-300 text-green-700 hover:bg-green-50"
                onClick={() => dispatch(summaryStatementSaved())}
              >
                <Check className="h-3.5 w-3.5" /> Save
              </Button>
            ) : (
              <Button size="sm" variant="outline" onClick={() => dispatch(editSummaryStatement())}>
                Edit
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <SummaryTable
        rowsToRender={rowsToRender}
        hiddenCount={hiddenCount}
        showAll={showAll}
        setShowAll={setShowAll}
      />
    </>
  )
}
