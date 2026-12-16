import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F1117] disabled:pointer-events-none disabled:opacity-40 cursor-pointer select-none",
  {
    variants: {
      variant: {
        primary:
          "bg-[#10B981] text-[#0F1117] font-semibold hover:bg-[#059669] rounded-lg",
        pill:
          "bg-[#10B981] text-[#0F1117] font-semibold hover:bg-[#059669] rounded-full px-8",
        pillBlue:
          "bg-[#3B82F6] text-white font-semibold hover:bg-[#2563EB] rounded-full px-8",
        secondary:
          "bg-[#222634] text-[#F3F4F6] border border-[#2A2F3F] hover:bg-[#2B3042] rounded-lg",
        outline:
          "bg-transparent text-[#F3F4F6] border border-[#2A2F3F] hover:bg-[#181B24] rounded-lg",
        ghost:
          "bg-transparent text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#222634]/70 rounded-lg",
        danger:
          "bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/35 hover:bg-[#EF4444]/25 rounded-lg",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 px-3 text-xs",
        lg: "h-11 px-7 text-sm",
        icon: "h-8 w-8",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";
