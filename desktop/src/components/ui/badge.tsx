import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors",
  {
    variants: {
      variant: {
        default:
          "border-[#2A2F3F] bg-[#222634] text-[#F3F4F6]",
        safe:
          "border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]",
        blue:
          "border-[#3B82F6]/35 bg-[#3B82F6]/12 text-[#60A5FA]",
        warning:
          "border-[#F59E0B]/35 bg-[#F59E0B]/12 text-[#FBBF24]",
        danger:
          "border-[#EF4444]/35 bg-[#EF4444]/12 text-[#F87171]",
        muted:
          "border-[#2A2F3F] bg-[#181B24] text-[#9CA3AF]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
