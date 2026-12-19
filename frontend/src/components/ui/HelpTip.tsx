import { useState, type ReactNode } from "react"

/* Guidance worth a hover but not permanent space (prototype ui.jsx:941-963):
   a small "i" that shows a wrapping tooltip. Tooltip.tsx is single-line, for
   column headers; this is for a few sentences. Reachable by keyboard
   (tabIndex + focus-within), not hover-only. */
export function HelpTip({ children, label = "Guidance" }: { children: ReactNode; label?: string }) {
  return (
    <span className="relative group inline-flex align-middle">
      <span
        tabIndex={0}
        aria-label={label}
        className="w-3.5 h-3.5 bg-blue-500 rounded-full flex items-center justify-center text-white text-[9px] font-bold cursor-help focus:outline-none focus:ring-2 focus:ring-blue-300"
      >
        i
      </span>
      <span
        role="tooltip"
        className="absolute left-0 top-full mt-1.5 w-80 px-3 py-2 bg-gray-900 text-white text-[11px] leading-relaxed font-normal normal-case tracking-normal rounded-md opacity-0 invisible group-hover:opacity-100 group-hover:visible group-focus-within:opacity-100 group-focus-within:visible transition-opacity duration-150 z-50 shadow-lg pointer-events-none"
      >
        {children}
      </span>
    </span>
  );
}

/* An info button that opens a panel of guidance in place (prototype
   ui.jsx:965-989), for content too long or structured for a tooltip. The
   panel renders inside the section rather than floating, so a scroll
   container can't clip it. */
export function InfoButton({ title = "Guidance", children }: { title?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="px-3 py-2">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 text-[11px] font-medium text-blue-700 hover:text-blue-900"
      >
        <span className="w-4 h-4 bg-blue-500 rounded-full flex items-center justify-center text-white text-[10px] font-bold">i</span>
        {open ? `Hide ${title.toLowerCase()}` : title}
      </button>
      {open && (
        <div className="mt-2 px-3 py-2.5 bg-blue-50 border border-blue-200 rounded-md text-[11px] leading-relaxed text-gray-700 space-y-2">
          {children}
        </div>
      )}
    </div>
  );
}
