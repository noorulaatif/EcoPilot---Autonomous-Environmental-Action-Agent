import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 active:scale-[0.98]",
  {
    variants: {
      variant: {
        default:
          "sheen bg-gradient-to-b from-emerald-400 via-emerald-500 to-teal-500 font-semibold text-emerald-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.38),0_14px_32px_-14px_rgba(16,185,129,0.95)] hover:brightness-110 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.42),0_16px_38px_-12px_rgba(16,185,129,1)]",
        secondary:
          "border border-emerald-700/50 bg-emerald-950/60 text-emerald-100 shadow-tile hover:border-emerald-500/60 hover:bg-emerald-900/60",
        outline:
          "border border-white/10 bg-white/[0.03] text-emerald-50 shadow-tile hover:border-emerald-500/40 hover:bg-emerald-900/30",
        ghost: "text-muted-foreground hover:bg-white/[0.06] hover:text-foreground",
        destructive:
          "sheen bg-gradient-to-b from-red-400 to-red-500 font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_12px_30px_-14px_rgba(239,68,68,0.9)] hover:brightness-110",
        "destructive-outline":
          "border border-red-900/60 bg-red-950/30 text-red-300 shadow-tile hover:border-red-600/60 hover:bg-red-950/60 hover:text-red-200",
        link: "text-emerald-300 underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8 rounded-xl px-3 text-xs",
        lg: "h-11 rounded-2xl px-6",
        icon: "h-9 w-9",
        "icon-sm": "h-7 w-7 rounded-lg [&_svg]:size-3.5",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
