import { Check, X } from "lucide-react"
import { Button } from "./Button"
import { useAppDispatch, useAppSelector } from "../../store/hooks"
import type { SectionKey } from "../../store/sections"
import { dismissAutoReopened, selectAutoReopened, selectEverSaved } from "../../store/slices/status"

interface MarkCompleteProps {
  done: boolean
  onClick: () => void
  onEdit: () => void
  disabled?: boolean
  disabledReason?: string
}

export function MarkComplete({ done, onClick, onEdit, disabled = false, disabledReason = "" }: MarkCompleteProps) {
  if (done) {
    return (
      <button
        onClick={onEdit}
        title="Click to reopen for editing"
        className="inline-flex items-center gap-1.5 rounded-full pl-3 pr-3.5 py-1 text-xs font-medium text-green-700 bg-green-50 border border-green-200 hover:bg-green-100"
      >
        <Check className="h-3.5 w-3.5" /> Section Completed
      </button>
    );
  }
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      title={disabled ? disabledReason : undefined}
      className={`gap-1.5 ${disabled ? "" : "border-blue-300 text-blue-700 hover:bg-blue-50"}`}
    >
      <Check className="h-3.5 w-3.5" /> Mark Complete
    </Button>
  );
}

// The Save Evidence + Tab Completed pair used by Population, Clinical,
// Predicted Effect, Functional Data and Informative Variants (prototype
// ui.jsx:712-799). Save Evidence publishes the section's live score; Tab
// Completed stays disabled until the evidence is saved, so the sidebar and
// Summary never show an unsaved score as signed off. saveDisabled blocks
// saving while something the section requires is missing.
//
// The reasons are written under the controls, not left in hover titles,
// because reviewers read a greyed-out checkbox as broken. The hint tells
// "never saved" from "changed since the last save", and a dismissible note
// says when the tab reopened on its own because its data changed after it
// was marked complete (store/sectionStatus.ts, useAutoUnmarkOnChange). Both
// come from the status slice, keyed by sectionKey.
interface SaveEvidenceAndCompleteProps {
  sectionKey: SectionKey
  complete: boolean
  completeDisabledReason?: string
  evidenceSaved: boolean
  onSaveEvidence: () => void
  onToggleComplete: (checked: boolean) => void
  saveDisabled?: boolean
  saveDisabledReason?: string
}

type SaveHint = { tone: "amber" | "gray"; text: string } | null

export function SaveEvidenceAndComplete({
  sectionKey,
  complete,
  completeDisabledReason,
  evidenceSaved,
  onSaveEvidence,
  onToggleComplete,
  saveDisabled = false,
  saveDisabledReason = "",
}: SaveEvidenceAndCompleteProps) {
  const dispatch = useAppDispatch();
  const everSaved = useAppSelector((state) => selectEverSaved(state, sectionKey));
  const reopened = useAppSelector((state) => selectAutoReopened(state, sectionKey)) && !complete;

  let hint: SaveHint = null;
  if (saveDisabled && saveDisabledReason) hint = { tone: "amber", text: `Can't save yet: ${saveDisabledReason}` };
  else if (!evidenceSaved) hint = everSaved
    ? { tone: "amber", text: "Changed since last save \u2014 click Save Evidence again to update the score, then tick Tab Completed." }
    : { tone: "gray", text: completeDisabledReason || "Click Save Evidence before checking Tab Completed." };

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-3">
        <Button
          size="sm"
          onClick={onSaveEvidence}
          disabled={saveDisabled}
          title={saveDisabled ? saveDisabledReason : undefined}
          className="!bg-blue-800 hover:!bg-blue-900 !text-white !border-blue-800"
        >
          Save Evidence
        </Button>
        <label
          className={`flex items-center gap-1.5 text-xs font-medium ${evidenceSaved ? "text-gray-700 cursor-pointer" : "text-gray-500"}`}
          title={!evidenceSaved ? completeDisabledReason : undefined}
        >
          <input
            type="checkbox"
            checked={complete}
            disabled={!evidenceSaved}
            onChange={(e) => onToggleComplete(e.target.checked)}
            className="rounded border-gray-300"
          />
          Tab Completed
        </label>
      </div>
      {reopened && (
        <div className="flex items-start gap-1.5 max-w-md text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
          <span>
            Reopened automatically: this tab's data changed after it was marked complete (this can include data
            refreshed from an external source such as gnomAD). Review it before marking it complete again.
          </span>
          <button className="flex-none text-amber-700 hover:text-amber-900" title="Dismiss" onClick={() => dispatch(dismissAutoReopened(sectionKey))}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {hint && (
        <p className={`max-w-md text-right text-xs ${hint.tone === "amber" ? "text-amber-700" : "text-gray-500"}`}>{hint.text}</p>
      )}
    </div>
  );
}
