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
          "inline-flex items-center justify-center gap-2 font-medium",
          "transition-all duration-[var(--transition-fast)]",
          "rounded-[var(--radius-md)] cursor-pointer",
          "disabled:opacity-50 disabled:cursor-not-allowed",
          "focus-visible:outline-2 focus-visible:outline-offset-2",
          "focus-visible:outline-[hsl(var(--color-brand))]",
          // Size
          size === "sm" && "h-7 px-3 text-xs",
          size === "md" && "h-8 px-4 text-sm",
          size === "lg" && "h-10 px-5 text-sm",
          // Variant
          variant === "primary" &&
            "bg-[hsl(var(--color-brand))] text-[hsl(var(--color-brand-text))] hover:bg-[hsl(var(--color-brand-hover))] active:bg-[hsl(var(--color-brand-active))] shadow-[var(--shadow-xs)]",
          variant === "secondary" &&
            "bg-[hsl(var(--color-surface))] text-[hsl(var(--color-text))] border border-[hsl(var(--color-border))] hover:bg-[hsl(var(--color-surface-hover))] hover:border-[hsl(var(--color-border-hover))] active:bg-[hsl(var(--color-surface-active))]",
          variant === "ghost" &&
            "text-[hsl(var(--color-text-secondary))] hover:bg-[hsl(var(--color-surface-hover))] hover:text-[hsl(var(--color-text))] active:bg-[hsl(var(--color-surface-active))]",
          variant === "danger" &&
            "bg-[hsl(var(--color-danger))] text-white hover:brightness-110 active:brightness-90",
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
