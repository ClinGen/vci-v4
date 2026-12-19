import { useState, type ReactNode } from "react"
import { Check, MoreHorizontal } from "lucide-react"
import { cn } from "../../lib/utils"

/* The "..." menu in a form's page header (prototype ui.jsx:787-851). Holds
   the actions that shouldn't compete with Save: rare ones (switching an
   observation's type), ones that change the shape of the form, and
   destructive ones (removing a source from scoring).

   Closes on an outside click through a transparent full-screen backdrop
   rather than a document listener: nothing to clean up, and the backdrop
   swallows the closing click so whatever is underneath isn't actioned. */
export function OverflowMenu({ label = "More actions", children }: { label?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-gray-300 bg-white text-gray-600 hover:bg-gray-50"
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div
            role="menu"
            className="absolute right-0 top-full mt-1 w-64 bg-white border border-gray-200 rounded-md shadow-lg z-50 py-1"
            onClick={() => setOpen(false)}
          >
            {children}
          </div>
        </>
      )}
    </div>
  );
}

interface OverflowMenuItemProps {
  onClick: () => void
  // Shows a tick, for toggle-style items.
  checked?: boolean
  // The destructive entry; give it `divider` too, so it can't be hit by momentum.
  danger?: boolean
  divider?: boolean
  children: ReactNode
}

export function OverflowMenuItem({ onClick, checked, danger, divider, children }: OverflowMenuItemProps) {
  return (
    <>
      {divider && <div className="my-1 border-t border-gray-200" />}
      <button
        type="button"
        role="menuitem"
        onClick={onClick}
        className={cn(
          "w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2",
          danger ? "text-red-700 hover:bg-red-50" : "text-gray-700 hover:bg-gray-50",
        )}
      >
        <span>{children}</span>
        {checked && <Check className="h-3.5 w-3.5 flex-none text-green-600" />}
      </button>
    </>
  );
}
