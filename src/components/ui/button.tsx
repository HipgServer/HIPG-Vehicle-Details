import * as React from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "outline" | "secondary" | "destructive" | "ghost";
  size?: "default" | "sm" | "lg" | "icon";
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", ...props }, ref) => {
    const variants: Record<string, string> = {
      default: "bg-[#1565d8] text-white hover:bg-[#1052b3] shadow-sm shadow-blue-600/20",
      outline:
        "border border-blue-200 bg-white text-[#1565d8] hover:bg-blue-50/70",
      secondary: "bg-[#e8f1ff] text-[#1565d8] hover:bg-blue-100",
      destructive: "bg-red-600 text-white hover:bg-red-700 shadow-sm",
      ghost: "text-slate-700 hover:bg-slate-100",
    };

    const sizes: Record<string, string> = {
      default: "min-h-[40px] h-auto px-4 py-2 text-sm",
      sm: "min-h-[34px] h-auto px-3 py-1.5 text-xs",
      lg: "min-h-[50px] h-auto px-5 py-3 text-sm sm:text-base",
      icon: "h-10 w-10",
    };

    return (
      <button
        ref={ref}
        className={cn(
          "inline-flex items-center justify-center gap-2 rounded-full font-semibold leading-tight text-center transition-all active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
