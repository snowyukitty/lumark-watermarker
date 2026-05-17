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
        "inline-flex max-w-full min-w-0 items-center px-2 py-1 text-[11px] font-semibold",
        "rounded-full leading-none border",
        variant === "default" &&
          "border-[hsl(var(--color-border-subtle))] bg-[hsl(var(--color-surface-muted)/0.74)] text-[hsl(var(--color-text-secondary))]",
        variant === "brand" &&
          "border-[hsl(var(--color-brand)/0.18)] bg-[hsl(var(--color-brand-subtle)/0.9)] text-[hsl(var(--color-brand))]",
        variant === "success" &&
          "border-[hsl(var(--color-success)/0.18)] bg-[hsl(var(--color-success-subtle)/0.86)] text-[hsl(var(--color-success))]",
        variant === "warning" &&
          "border-[hsl(var(--color-warning)/0.2)] bg-[hsl(var(--color-warning-subtle)/0.86)] text-[hsl(var(--color-warning))]",
        variant === "danger" &&
          "border-[hsl(var(--color-danger)/0.2)] bg-[hsl(var(--color-danger-subtle)/0.86)] text-[hsl(var(--color-danger))]",
        variant === "experimental" &&
          "border-amber-500/20 bg-gradient-to-b from-amber-500/10 to-orange-500/10 text-amber-700 dark:text-amber-300",
        className
      )}
    >
      <span className="min-w-0 truncate">{children}</span>
    </span>
  );
};
