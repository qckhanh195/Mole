import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type, ...props }, ref) => (
  <input
    type={type}
    className={cn(
      "flex h-9 w-full rounded-lg border border-[#2A2F3F] bg-[#0F1117] px-3 py-1.5 text-sm text-[#F3F4F6] placeholder:text-[#6B7280] focus-visible:outline-none focus-visible:border-[#10B981] transition-colors disabled:cursor-not-allowed disabled:opacity-50",
      className,
    )}
    ref={ref}
    {...props}
  />
));
Input.displayName = "Input";
