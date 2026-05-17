import React from "react";
import { cn } from "../../lib/utils";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  children: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "secondary", size = "md", className, children, ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(
          // Base
          "inline-flex min-w-0 items-center justify-center gap-2 whitespace-nowrap font-semibold",
          "transition-all duration-[var(--transition-fast)]",
          "rounded-[var(--radius-md)] cursor-pointer",
          "disabled:cursor-not-allowed disabled:grayscale-[0.2]",
          "focus-visible:outline-2 focus-visible:outline-offset-2",
          "focus-visible:outline-[hsl(var(--color-brand)/0.7)]",
          // Size
          size === "sm" && "h-8 px-3 text-xs",
          size === "md" && "h-9 px-4 text-sm",
          size === "lg" && "h-10 px-5 text-sm",
          // Variant
          variant === "primary" &&
            "bg-gradient-to-b from-[hsl(var(--color-brand))] to-[hsl(var(--color-brand-active))] text-[hsl(var(--color-brand-text))] shadow-[var(--shadow-brand)] hover:brightness-[1.04] active:translate-y-px active:brightness-[0.98] disabled:opacity-70 disabled:shadow-none",
          variant === "secondary" &&
            "field-base text-[hsl(var(--color-text))] hover:border-[hsl(var(--color-border-hover))] hover:bg-[hsl(var(--color-surface-hover))] active:translate-y-px active:bg-[hsl(var(--color-surface-active))] disabled:opacity-60",
          variant === "ghost" &&
            "text-[hsl(var(--color-text-secondary))] hover:bg-[hsl(var(--color-surface-hover)/0.78)] hover:text-[hsl(var(--color-text))] active:bg-[hsl(var(--color-surface-active))] disabled:opacity-55",
          variant === "danger" &&
            "bg-gradient-to-b from-[hsl(var(--color-danger))] to-[hsl(var(--color-danger)/0.86)] text-white shadow-[var(--shadow-sm)] hover:brightness-105 active:translate-y-px active:brightness-95 disabled:opacity-60",
          className
        )}
        {...props}
      >
        {children}
      </button>
    );
  }
);
Button.displayName = "Button";
