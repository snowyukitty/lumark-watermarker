import React from "react";
import { cn } from "../../lib/utils";

interface BadgeProps {
  variant?:
    | "default"
    | "brand"
    | "success"
    | "warning"
    | "danger"
    | "experimental"
    | "muted";
  size?: "sm" | "md";
  children: React.ReactNode;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  variant = "default",
  size = "md",
  children,
  className,
}) => {
  return (
    <span
      className={cn(
        "inline-flex min-w-0 max-w-full items-center rounded-[var(--r-full)] font-medium leading-none",
        size === "sm" && "px-1.5 py-[3px] text-[10px]",
        size === "md" && "px-2 py-[3px] text-[10.5px]",
        variant === "default" &&
          "border border-[hsl(var(--color-hairline))] bg-[hsl(var(--color-surface))] text-[hsl(var(--color-text-2))]",
        variant === "muted" &&
          "border-0 bg-[hsl(var(--color-surface-2))] text-[hsl(var(--color-text-3))]",
        variant === "brand" &&
          "border border-[hsl(var(--color-brand)/0.2)] bg-[hsl(var(--color-brand-tint))] text-[hsl(var(--color-brand))]",
        variant === "success" &&
          "border border-[hsl(var(--color-positive)/0.22)] bg-[hsl(var(--color-positive-tint))] text-[hsl(var(--color-positive))]",
        variant === "warning" &&
          "border border-[hsl(var(--color-warn)/0.24)] bg-[hsl(var(--color-warn-tint))] text-[hsl(var(--color-warn))]",
        variant === "danger" &&
          "border border-[hsl(var(--color-danger)/0.24)] bg-[hsl(var(--color-danger-tint))] text-[hsl(var(--color-danger))]",
        variant === "experimental" &&
          "border border-[hsl(var(--color-warn)/0.26)] bg-[hsl(var(--color-warn-tint))] text-[hsl(var(--color-warn))]",
        className
      )}
    >
      <span className="min-w-0 truncate">{children}</span>
    </span>
  );
};
