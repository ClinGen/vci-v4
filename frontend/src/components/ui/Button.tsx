import type { ComponentProps } from "react"
import { cn } from "../../lib/utils"

// Prototype ui.jsx:45-58. Three variants and two sizes; anything else is a
// className on top (cn lets a caller's classes win over these).
const VARIANTS = {
  default: "bg-blue-600 text-white hover:bg-blue-700",
  outline: "border border-gray-300 bg-white hover:bg-gray-50 text-gray-700",
  ghost: "text-blue-600 hover:bg-blue-50",
};

const SIZES = {
  default: "h-9 px-3.5 py-1.5",
  sm: "h-7 px-2.5 text-xs",
};

interface ButtonProps extends ComponentProps<"button"> {
  variant?: keyof typeof VARIANTS
  size?: keyof typeof SIZES
}

export function Button({ className, variant = "default", size = "default", ...props }: ButtonProps) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center rounded-md text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed",
        VARIANTS[variant] ?? VARIANTS.default,
        SIZES[size] ?? SIZES.default,
        className,
      )}
      {...props}
    />
  );
}
