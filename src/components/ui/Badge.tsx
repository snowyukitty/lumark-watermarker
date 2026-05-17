import React from "react";
import { cn } from "../../lib/utils";

interface BadgeProps {
  variant?: "default" | "brand" | "success" | "warning" | "danger" | "experimental";
  children: React.ReactNode;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  variant = "default",
  children,
  className,
}) => {
  return (
    <span
      className={cn(
        "inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold",
        "rounded-[var(--radius-sm)] uppercase tracking-wider leading-none",
        variant === "default" &&
          "bg-[hsl(var(--color-bg-tertiary))] text-[hsl(var(--color-text-secondary))]",
        variant === "brand" &&
          "bg-[hsl(var(--color-brand-subtle))] text-[hsl(var(--color-brand))]",
        variant === "success" &&
          "bg-[hsl(var(--color-success-subtle))] text-[hsl(var(--color-success))]",
        variant === "warning" &&
          "bg-[hsl(var(--color-warning-subtle))] text-[hsl(var(--color-warning))]",
        variant === "danger" &&
          "bg-[hsl(var(--color-danger-subtle))] text-[hsl(var(--color-danger))]",
        variant === "experimental" &&
          "bg-gradient-to-r from-amber-500/10 to-orange-500/10 text-amber-600 border border-amber-500/20",
        className
      )}
    >
      {children}
    </span>
  );
};
