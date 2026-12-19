import { useState, type ReactNode } from "react"
import { FieldRow } from "./Modal"

interface ExonPresenceFieldProps {
  // The record-level answer ("" until answered).
  value: string
  // Label of the tab it was answered on ("" until answered).
  setOn?: string
  onChange: (value: string) => void
  // Label of the tab rendering this field; the caller records it as setOn.
  thisTab: string
  // A short line on what the answer does on this tab.
  effect?: ReactNode
  options: { value: string; label: string }[]
  dense?: boolean
}

// The record-level "exon containing the VBC is present in..." question
// (prototype ui.jsx:507-557), asked by Clinical and Locus (CLN_AFF/CLN_DNV)
// and Predicted Effect (Molecular Mechanism matrix, missense amino-acid exon
// step). One answer is shared by every place that asks it, so the tabs can't
// disagree. Unanswered: a select. Answered: a one-line summary naming the tab
// it was answered on, with Change to reopen the select. Props only: each tab
// wires it to the record slice (setExonPresence, which logs "Exon presence
// set" to the audit trail).
export function ExonPresenceField({ value, setOn, onChange, thisTab, effect, options, dense }: ExonPresenceFieldProps) {
  const [editing, setEditing] = useState(false);
  const label = options.find((o) => o.value === value)?.label;
  const showSelect = !value || editing;
  const elsewhere = Boolean(value && setOn && setOn !== thisTab);
  return (
    <div>
      <FieldRow dense={dense} label="Exon containing the VBC is present in" required empty={!value}>
        {showSelect ? (
          <div className="flex items-center gap-2">
            <select
              className={`w-full border rounded-md ${dense ? "p-1" : "p-2"} bg-white text-xs`}
              value={value}
              onChange={(e) => { onChange(e.target.value); setEditing(false); }}
            >
              <option value="">Select...</option>
              {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            {editing && (
              <button type="button" className="text-xs text-gray-500 hover:text-gray-700 underline flex-none" onClick={() => setEditing(false)}>Cancel</button>
            )}
          </div>
        ) : (
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="text-gray-900">
              <span className="font-semibold">{label}</span>
              {elsewhere && <span className="text-gray-500"> {"·"} answered on {setOn}</span>}
            </span>
            <button type="button" className="text-xs text-blue-700 hover:underline flex-none" onClick={() => setEditing(true)}>Change</button>
          </div>
        )}
      </FieldRow>
      {(effect || showSelect || elsewhere) && (
        <p className={`${dense ? "px-2" : "px-3"} pb-2 text-[11px] text-gray-600`}>
          {effect}{effect ? " " : ""}
          One answer for the whole record, shared by the Clinical and Locus and Predicted Effect tabs {"—"} changing it here changes it on both.
        </p>
      )}
    </div>
  );
}
