// Field rows used by POP_FRQ and POP_HMZ (prototype
// PopulationObservationsSection.jsx:20-336).
import { useState } from "react";
import { AlertTriangle, ChevronDown } from "lucide-react";
import { FieldRow } from "../../ui/Modal";
import { ExternalLinkIconSvg } from "../../ui/ExtIcon";
import { DAFT_METHODS, POP_FRQ_OTHER_SOURCE_PLP_OPTIONS, daftMethod, type PopScoringMode } from "../../../lib/scoring";
import { FAF_QC_FLAGS, fafQcFlagLabel, type FafQcFlag } from "../../../lib/gnomadClient";
import type { ClinvarStatus } from "../../../store/selectors/clinvar";

// One width for every control in the scoring rows, so the right edge of
// each code is a straight line.
export const CONTROL_W = "w-56";

/* Source is a picked value rather than free text: it's almost always the
   gnomAD release the panel below fetched, and typing that by hand invites
   typos that make two curations look like they used different sources.
   "Other" keeps free text for anything else (an in-house cohort, a
   disease-specific database). */
interface SourceFieldRowProps {
  label: string;
  defaultLabel: string;
  option: string;
  other: string;
  setOption: (value: string) => void;
  setOther: (value: string) => void;
}

export function SourceFieldRow({ label, defaultLabel, option, other, setOption, setOther }: SourceFieldRowProps) {
  return (
    <FieldRow
      split
      label={label}
      info={option === "other" && !other.trim() ? <span className="text-gray-600">Name the source you used.</span> : null}
    >
      <div className="flex flex-col items-end gap-1.5">
        <select className={`${CONTROL_W} border rounded-md p-1.5 bg-white text-xs`} value={option} onChange={(e) => setOption(e.target.value)}>
          <option value="gnomad">{defaultLabel}</option>
          <option value="other">Other...</option>
        </select>
        {option === "other" && (
          <input
            className={`${CONTROL_W} border rounded-md p-1.5 text-xs`}
            placeholder="e.g. in-house cohort, TOPMed"
            value={other}
            onChange={(e) => setOther(e.target.value)}
          />
        )}
      </div>
    </FieldRow>
  );
}

/* How a code is scored: one control, because the modes are mutually
   exclusive. At the top of its code because it decides whether the fields
   below matter. A dropdown rather than radios: the answer is "Automatic"
   in almost every curation. Because a collapsed dropdown hides the
   override, `warning` names this control when QC flags are set. */
interface ScoringModeRowProps {
  modes: PopScoringMode[];
  mode: string;
  setMode: (mode: string) => void;
  // Why the mode changed on its own (a gnomAD not-found answer).
  note?: string | null;
  // A prompt, not an action: flags are a reason to look, not a reason for
  // the app to decide (non_par is set on every X-linked variant outside the
  // pseudoautosomal regions).
  warning?: string | null;
}

export function ScoringModeRow({ modes, mode, setMode, note, warning }: ScoringModeRowProps) {
  return (
    <div className="flex items-start justify-between gap-3 py-2 px-3">
      <div className="min-w-0 flex-1">
        <div className="text-xs font-semibold text-gray-900">Scoring</div>
        {note && <div className="text-xs text-gray-600 mt-1">{note}</div>}
        {warning && (
          <div className="text-xs text-amber-800 mt-1 flex items-start gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 flex-none mt-0.5" />
            <span>{warning}</span>
          </div>
        )}
      </div>
      <select
        className={`${CONTROL_W} flex-none border rounded-md p-1.5 bg-white text-xs ${mode !== "auto" ? "border-amber-400 text-amber-900" : ""}`}
        value={mode}
        onChange={(e) => setMode(e.target.value)}
      >
        {/* The hint is in the option text so each choice's consequence is
            readable while the list is open. */}
        {modes.map((m) => (
          <option key={m.key} value={m.key}>
            {m.label} {"—"} {m.hint}
          </option>
        ))}
      </select>
    </div>
  );
}

/* The value and reason an override supplies. Shown for every mode except
   Automatic, ND and NA included (the easiest to set, so the easiest to
   leave unexplained). Only Manual asks for a number. */
interface OverrideFieldsProps {
  code: string;
  mode: string;
  value: string;
  setValue: (value: string) => void;
  rationale: string;
  setRationale: (value: string) => void;
}

export function OverrideFields({ code, mode, value, setValue, rationale, setRationale }: OverrideFieldsProps) {
  const needsValue = mode === "manual";
  const missingRationale = !rationale.trim();
  return (
    <div className="px-3 py-2.5 bg-amber-50">
      <div className={`grid gap-2 ${needsValue ? "sm:grid-cols-[10rem_1fr]" : ""}`}>
        {needsValue && (
          <div>
            <label className="text-xs text-gray-700 block mb-0.5">
              {code} value <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              step="any"
              placeholder="e.g. -3.0"
              className="w-full border rounded-md p-2 font-mono text-xs"
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </div>
        )}
        <div>
          <label className="text-xs text-gray-700 block mb-0.5">
            Rationale <span className="text-red-500">*</span>
          </label>
          <input
            placeholder="Why this code isn't being scored automatically"
            className="w-full border rounded-md p-2 text-xs"
            value={rationale}
            onChange={(e) => setRationale(e.target.value)}
          />
        </div>
      </div>
      {missingRationale && <p className="text-xs text-amber-800 mt-1.5">{code} stays Not Evaluated until a rationale is recorded.</p>}
    </div>
  );
}

/* Figure 1's >=15x DAFT question (Supplement 3), shown only while POP_FRQ
   is −6.0. Radios, so each answer's outcome is readable before picking.
   ClinVar is a hint, not the answer: the question also covers other
   reliable sources and risk alleles, which is the curator's judgment. */
interface OtherSourcePlpCheckProps {
  value: string;
  setValue: (answer: "yes" | "no") => void;
  note: string;
  setNote: (value: string) => void;
  missing: boolean;
  clinvarClassification: string | null;
  clinvarStatus: ClinvarStatus;
}

export function OtherSourcePlpCheck({ value, setValue, note, setNote, missing, clinvarClassification, clinvarStatus }: OtherSourcePlpCheckProps) {
  return (
    <div className={`mb-2 px-3 py-2.5 border rounded-md bg-white ${missing ? "border-amber-400" : "border-blue-200"}`}>
      <p className="text-xs font-semibold text-gray-900">
        Has this variant been classified as Pathogenic/Likely Pathogenic, or as a risk allele (e.g. hypomorphic), by another reliable
        source? <span className="text-red-500">*</span>
      </p>
      <p className="text-xs text-gray-600 mt-0.5">
        Required at POP_FRQ {"−"}6.0 (Supplement 3, Figure 1, {"≥"}15{"×"} DAFT).
      </p>
      <p className="text-xs text-gray-600 mt-1.5">
        ClinVar (hint only):{" "}
        {clinvarStatus === "loading" ? (
          "loading…"
        ) : clinvarClassification ? (
          <span className="font-medium text-gray-800">{clinvarClassification}</span>
        ) : clinvarStatus === "error" ? (
          "couldn’t be fetched — see General Information"
        ) : (
          "no classification found"
        )}
      </p>
      <div className="mt-2 space-y-1.5">
        {POP_FRQ_OTHER_SOURCE_PLP_OPTIONS.map((o) => (
          <label key={o.key} className="flex items-start gap-2 text-xs cursor-pointer">
            <input type="radio" name="pop-frq-other-source-plp" className="mt-0.5" checked={value === o.key} onChange={() => setValue(o.key)} />
            <span>
              <span className={value === o.key ? "font-semibold text-gray-900" : "text-gray-800"}>{o.label}</span>
              <span className="block text-gray-500">
                {"→"} {o.outcome}
              </span>
            </span>
          </label>
        ))}
      </div>
      <label className="text-xs text-gray-700 block mt-2 mb-1">Sources checked (optional)</label>
      <textarea
        className="w-full border border-gray-300 rounded-md p-2 text-xs"
        rows={2}
        placeholder="e.g. ClinVar, LOVD, internal database"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
    </div>
  );
}

/* Which of Supplement 3's four routes to a DAFT was taken. Records the
   method only: it doesn't help choose one or compute a DAFT. */
interface DaftMethodRowProps {
  methodKey: string;
  setMethodKey: (key: string) => void;
}

export function DaftMethodRow({ methodKey, setMethodKey }: DaftMethodRowProps) {
  const method = daftMethod(methodKey);
  return (
    <FieldRow
      split
      required
      label="DAFT method"
      info={
        !methodKey ? (
          <span className="text-gray-600">Record which method produced the threshold above.</span>
        ) : method?.link ? (
          <span className="text-gray-600">
            Per Supplement 3, using{" "}
            <a href={method.link} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:text-blue-800 inline-flex items-center gap-1">
              the cardiodb calculator <ExternalLinkIconSvg />
            </a>
          </span>
        ) : null
      }
    >
      <select className={`${CONTROL_W} border rounded-md p-1.5 bg-white text-xs`} value={methodKey} onChange={(e) => setMethodKey(e.target.value)}>
        <option value="">Select...</option>
        {DAFT_METHODS.map((m) => (
          <option key={m.key} value={m.key}>
            {m.label}
          </option>
        ))}
      </select>
    </FieldRow>
  );
}

/* Which QC flags apply to this variant. Collapsed to one summary row:
   gnomAD answers this automatically and the answer is usually "none".
   Expanded, the flags gnomAD can detect come first, and those that can only
   be ticked by hand sit below a divider. */
interface QcFlagPickerProps {
  flags: string[];
  // Whether gnomAD data has been fetched: an empty box means "none found"
  // only once something has looked.
  checked: boolean;
  setFlags: (flags: string[]) => void;
  sourceLabel: string;
}

export function QcFlagPicker({ flags, checked, setFlags, sourceLabel }: QcFlagPickerProps) {
  const [open, setOpen] = useState(false);
  const toggle = (key: string) => setFlags(flags.includes(key) ? flags.filter((k) => k !== key) : [...flags, key]);

  const autoFlags = FAF_QC_FLAGS.filter((f) => f.source !== "unavailable");
  const manualFlags = FAF_QC_FLAGS.filter((f) => f.source === "unavailable");
  const summary = flags.length ? flags.join(", ") : checked ? "None detected" : "Not checked yet";

  const flagRow = (f: FafQcFlag) => (
    <label key={f.key} className="flex items-center gap-2 py-0.5 text-xs cursor-pointer hover:bg-gray-50 rounded">
      <input type="checkbox" className="flex-none" checked={flags.includes(f.key)} onChange={() => toggle(f.key)} />
      <span className="flex-1 text-gray-700">{f.label}</span>
      <span className="font-mono text-[11px] text-gray-500">{f.key}</span>
    </label>
  );

  return (
    <div>
      <div className="flex items-start justify-between gap-3 py-2 px-3">
        <div className="text-xs font-medium text-gray-700 min-w-0 flex-1">FAF QC flags</div>
        <div className={`${CONTROL_W} flex-none flex items-baseline justify-between gap-2`}>
          <span
            className={`min-w-0 truncate text-xs ${flags.length ? "font-mono text-amber-800" : "text-gray-500"}`}
            title={flags.length ? flags.map((k) => fafQcFlagLabel(k)).join(", ") : undefined}
          >
            {summary}
          </span>
          <button
            type="button"
            onClick={() => setOpen(!open)}
            className="flex-none inline-flex items-center gap-0.5 text-xs text-blue-700 hover:text-blue-900"
          >
            Edit
            <ChevronDown className={`h-3 w-3 transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
        </div>
      </div>

      {open && (
        <div className="px-3 pb-2.5 -mt-1">
          <p className="text-[11px] text-gray-500 mb-1">{checked ? `Checked against ${sourceLabel}` : "Fetch gnomAD data below to check automatically"}</p>
          {autoFlags.map(flagRow)}
          <div className="flex items-center gap-2 my-1.5">
            <span className="h-px flex-1 bg-gray-200" />
            <span className="text-[10px] text-gray-500">Must check this flag manually.</span>
            <span className="h-px flex-1 bg-gray-200" />
          </div>
          {manualFlags.map(flagRow)}
        </div>
      )}
    </div>
  );
}
