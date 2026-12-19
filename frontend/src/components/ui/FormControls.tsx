import type { ComponentProps, ReactNode } from "react"
import { cn } from "../../lib/utils"

/* Form control primitives (prototype ui.jsx:336-370), so fields that do the
   same job look the same: one padding, one background, full width unless the
   caller says otherwise. The border color is left at Tailwind's default so
   these match controls elsewhere that use a raw `border` class. `className`
   is added on top (a caller's classes win), so layout such as flex-1 or a
   width override can still be set per use. */
const CONTROL_BASE = "w-full border rounded-md p-2 text-xs bg-white disabled:bg-gray-100 disabled:cursor-not-allowed";

export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return <select className={cn(CONTROL_BASE, className)} {...props}>{children}</select>;
}

export function TextInput({ className, mono, ...props }: ComponentProps<"input"> & { mono?: boolean }) {
  return <input type="text" className={cn(CONTROL_BASE, mono && "font-mono", className)} {...props} />;
}

// Numbers are monospaced everywhere in this app (gnomAD counts, odds ratios,
// allele frequencies), so it's the default here.
export function NumberInput({ className, ...props }: ComponentProps<"input">) {
  return <input type="number" className={cn(CONTROL_BASE, "font-mono", className)} {...props} />;
}

export function TextArea({ className, rows = 3, ...props }: ComponentProps<"textarea">) {
  return <textarea rows={rows} className={cn(CONTROL_BASE, className)} {...props} />;
}

/* FieldNote (prototype ui.jsx:372-409): the short line under a field or at
   the foot of a section ("Per Supplement 4, Table 5...", "Caveat not
   confirmed -- inconclusive"). One size (11px); tone is carried by color.
     guidance (default) - how the code is scored; reference text, so gray-600
                          and upright: it recedes behind the fields but stays
                          above 4.5:1 contrast on the gray panels it sits in
     warning            - amber, "this won't count / reconsider this"; the
                          notes a curator has to notice
     muted              - incidental hints */
const FIELD_NOTE_TONES = {
  guidance: "text-gray-600",
  warning: "text-amber-700",
  muted: "text-gray-600",
};

interface FieldNoteProps {
  tone?: keyof typeof FIELD_NOTE_TONES
  className?: string
  children: ReactNode
}

export function FieldNote({ tone = "guidance", className, children }: FieldNoteProps) {
  return (
    <p className={cn("px-3 py-1.5 text-[11px] leading-relaxed", FIELD_NOTE_TONES[tone] ?? FIELD_NOTE_TONES.guidance, className)}>
      {children}
    </p>
  );
}
