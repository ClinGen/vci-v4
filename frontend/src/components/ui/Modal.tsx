import { X } from "lucide-react"
import { cn } from "../../lib/utils"

interface ModalProps {
  title: string
  onClose: () => void
  headerRight?: React.ReactNode
  navItems?: { id: string; label: string }[]
  children: React.ReactNode
}

export function Modal({ title, onClose, headerRight, navItems, children }: ModalProps) {
  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  return (
    <div className="fixed inset-0 bg-black/40 flex items-start justify-center z-50 overflow-y-auto py-8 px-5" onClick={onClose}>
      <div className="bg-blue-50 rounded-lg shadow-2xl w-full max-w-4xl max-h-[80vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-2.5 bg-blue-600 flex-none">
          <h2 className="font-serif text-sm font-bold text-white">{title}</h2>
          <div className="flex items-center gap-3">
            {headerRight}
            <button onClick={onClose} className="text-blue-200 hover:text-white">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
        {navItems && navItems.length > 0 && (
          <div className="flex-none bg-gray-50 border-b border-gray-200 px-3 py-1.5 flex gap-1.5 overflow-x-auto">
            {navItems.map((n) => (
              <button
                key={n.id}
                onClick={() => scrollTo(n.id)}
                className="px-2.5 py-1 rounded-full border border-gray-300 bg-white text-xs text-gray-700 hover:bg-gray-100 hover:text-gray-900 whitespace-nowrap flex-none"
              >
                {n.label}
              </button>
            ))}
          </div>
        )}
        <div className="overflow-y-auto p-4 text-xs">{children}</div>
      </div>
    </div>
  );
}

interface FieldRowProps {
  label: React.ReactNode
  required?: boolean
  dense?: boolean
  // Value beside a label that can take the row's full width.
  split?: boolean
  // Label above the control, for narrow columns such as the proband form's
  // half-width Sex/Age grid, where the 170/230px label gutter leaves no room.
  stacked?: boolean
  // Promotes the label where rows aren't equally important (POP_FRQ: DAFT and
  // FAF produce the score; the source and QC rows below only qualify it).
  strong?: boolean
  info?: React.ReactNode
  // Still accepted from every caller but no longer paints anything: the gray
  // fill on required-but-empty rows read as "disabled". Required rows are
  // marked by the red asterisk and the blue left stripe (prototype
  // ui.jsx:279-293).
  empty?: boolean
  children: React.ReactNode
}

export function FieldRow({ label, required, dense, split, stacked, strong, info, children }: FieldRowProps) {
  const labelTone = strong ? "font-semibold text-gray-900" : "font-medium text-gray-700";
  const stripe = required ? "border-blue-300" : "border-transparent";
  const requiredMark = required && <span className="text-red-500 ml-1">*</span>;
  if (stacked) {
    return (
      <div className={cn("px-3 py-2 border-l-2", stripe)}>
        <label className={cn("text-xs block mb-1", labelTone)}>
          {label}
          {requiredMark}
        </label>
        {info && <div className="text-xs text-gray-600 mb-1">{info}</div>}
        <div className="text-xs">{children}</div>
      </div>
    );
  }
  if (split) {
    return (
      <div className={cn("flex items-start justify-between gap-3 py-2 px-3 border-l-2", stripe)}>
        <div className="min-w-0 flex-1">
          <div className={cn("text-xs", labelTone)}>
            {label}
            {requiredMark}
          </div>
          {info && <div className="text-xs text-gray-600 mt-1">{info}</div>}
        </div>
        <div className="flex-none text-xs">{children}</div>
      </div>
    );
  }
  return (
    <div className={cn("grid items-start px-3 border-l-2", dense ? "grid-cols-[170px_1fr] gap-2 py-1.5" : "grid-cols-[230px_1fr] gap-2 py-2", stripe)}>
      <label className={cn("text-xs", labelTone, dense ? "pt-1" : "pt-1.5")}>
        {label}
        {requiredMark}
      </label>
      <div className="text-xs">{children}</div>
    </div>
  );
}

// "scoring" (blue, the app's color for anything that produces points, like
// Card tone="action") or "neutral" (gray, for sections that only record what
// a source says).
const MODAL_SECTION_TONES = {
  scoring: { box: "border-blue-200 divide-blue-100 border-l-blue-500", head: "bg-blue-50/80" },
  neutral: { box: "border-gray-200 divide-gray-100 border-l-gray-400", head: "bg-gray-50" },
};

interface ModalSectionProps {
  id?: string
  title: React.ReactNode
  badge?: React.ReactNode
  note?: React.ReactNode
  tone?: keyof typeof MODAL_SECTION_TONES
  composer?: boolean
  children?: React.ReactNode
}

// Prototype ui.jsx:411-457. The title sits inside the box as a tinted header
// strip with a colored left edge, so each section of a long form reads as a
// separate block. focus-within rings the section being worked on (only one
// holds focus at a time); the others are left as they are, not dimmed.
export function ModalSection({ id, title, badge, note, tone = "scoring", composer, children }: ModalSectionProps) {
  const t = MODAL_SECTION_TONES[tone] ?? MODAL_SECTION_TONES.scoring;
  return (
    <section id={id} className="mb-4">
      <div
        className={cn(
          "border border-l-4 rounded-md divide-y bg-white transition-colors focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-300",
          t.box,
          composer && "border-dashed",
        )}
      >
        {/* Rounded itself rather than overflow-hidden on the box, which would
            clip HelpTip popovers and dropdown panels inside. */}
        <div className={cn("flex items-center justify-between gap-2 px-3 py-2 rounded-tr-[5px]", t.head)}>
          <h3 className="font-serif text-[13px] font-bold text-gray-900">{title}</h3>
          {badge}
        </div>
        {note && <p className="px-3 py-1.5 text-xs text-gray-500">{note}</p>}
        {children}
      </div>
    </section>
  );
}

// Small uppercase label grouping several ModalSections under one heading
// (e.g. "Case-level evidence (CLN)" vs "Locus evidence (LOC)" in the proband
// form's scoring column). Same treatment as the sidebar's group labels.
export function ModalSectionGroupLabel({ children }: { children: React.ReactNode }) {
  return <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 mt-1 mb-1.5 px-0.5">{children}</div>;
}
