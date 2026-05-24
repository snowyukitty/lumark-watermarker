import React from "react";
import { cn } from "../../lib/utils";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "subtle";
  size?: "sm" | "md" | "lg";
  children: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    { variant = "secondary", size = "md", className, children, ...props },
    ref
  ) => {
    return (
      <button
        ref={ref}
        className={cn(
          "inline-flex min-w-0 items-center justify-center gap-2 whitespace-nowrap font-medium",
          "rounded-[var(--r-3)] transition-[color,background-color,border-color,box-shadow,transform] duration-[150ms]",
          "cursor-pointer select-none",
          "active:scale-[0.97] active:transition-none",
          "disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100",
          "focus-visible:outline-none focus-visible:[box-shadow:var(--ring-focus)]",
          size === "sm" && "h-8 gap-1.5 px-4 text-[12px]",
          size === "md" && "h-9 px-5 text-[13px]",
          size === "lg" && "h-12 px-7 text-[13.5px]",
          variant === "primary" &&
            "bg-[hsl(var(--color-ink))] text-[hsl(var(--color-text-on-ink))] hover:bg-[hsl(var(--color-ink-hover))] hover:shadow-[0_2px_8px_hsl(var(--color-ink)/0.25)] active:bg-[hsl(var(--color-ink-press))]",
          variant === "secondary" &&
            "bg-[hsl(var(--color-surface))] text-[hsl(var(--color-text))] border border-[hsl(var(--color-hairline))] hover:bg-[hsl(var(--color-surface-hover))] hover:border-[hsl(var(--color-hairline-strong))] active:bg-[hsl(var(--color-surface-active))]",
          variant === "subtle" &&
            "bg-[hsl(var(--color-surface-2))] text-[hsl(var(--color-text))] hover:bg-[hsl(var(--color-surface-hover))]",
          variant === "ghost" &&
            "text-[hsl(var(--color-text-2))] hover:bg-[hsl(var(--color-surface-hover))] hover:text-[hsl(var(--color-text))]",
          variant === "danger" &&
            "bg-[hsl(var(--color-danger))] text-white hover:brightness-[1.05] active:brightness-[0.96]",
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
