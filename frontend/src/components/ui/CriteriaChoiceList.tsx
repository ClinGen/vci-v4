import { cn, formatSignedScore } from "../../lib/utils"

export interface CriteriaChoice {
  value: string
  points: number
  // One criterion sentence per line.
  conditions: string[]
  // How the conditions combine: either is enough ("or") or both are needed
  // ("and"). Only shown when there's more than one condition.
  joiner?: "or" | "and"
}

interface CriteriaChoiceListProps {
  name: string
  value: string
  onChange: (value: string) => void
  options: CriteriaChoice[]
}

// A points ladder as radio rows (prototype ui.jsx:467-505), for Predicted
// Effect's "Initial Evidence Points" scales, whose options are criteria
// sentences a native <select> can only show as one long line. Each row: the
// points in a fixed left column, then the conditions one per line, with the
// connector in a small gutter so it's clear whether either condition is
// enough or both are needed.
export function CriteriaChoiceList({ name, value, onChange, options }: CriteriaChoiceListProps) {
  return (
    <div role="radiogroup" className="flex flex-col gap-0.5">
      {options.map((o) => {
        const selected = value === o.value;
        const multi = o.conditions.length > 1;
        return (
          <label
            key={o.value}
            className={cn(
              "flex items-start gap-2 text-xs rounded px-1.5 py-1 cursor-pointer",
              selected ? "bg-blue-50 ring-1 ring-blue-200" : "hover:bg-gray-50",
            )}
          >
            <input type="radio" name={name} className="mt-0.5 flex-none" checked={selected} onChange={() => onChange(o.value)} />
            <span className="w-9 flex-none font-mono text-gray-900 text-right">{formatSignedScore(o.points)}</span>
            <span className="flex-1 min-w-0 grid grid-cols-[2.75rem_1fr] gap-x-1 gap-y-0.5">
              {o.conditions.map((c, i) => (
                <span key={i} className="contents">
                  <span className="text-[10px] uppercase tracking-wide text-gray-400 pt-px">
                    {multi ? (i === 0 ? (o.joiner === "or" ? "either" : "") : o.joiner) : ""}
                  </span>
                  <span className="text-gray-800">{c}</span>
                </span>
              ))}
            </span>
          </label>
        );
      })}
    </div>
  );
}
