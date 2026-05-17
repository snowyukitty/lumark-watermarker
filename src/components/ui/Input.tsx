import React from "react";
import { cn } from "../../lib/utils";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  description?: string;
  error?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, description, error, className, id, ...props }, ref) => {
    const inputId = id ?? label?.toLowerCase().replace(/\s/g, "-");
    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="text-xs font-medium text-[hsl(var(--color-text-secondary))]"
          >
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          className={cn(
            "h-8 w-full rounded-[var(--radius-md)] border px-3 text-sm",
            "bg-[hsl(var(--color-surface))] text-[hsl(var(--color-text))]",
            "border-[hsl(var(--color-border))]",
            "placeholder:text-[hsl(var(--color-text-tertiary))]",
            "transition-colors duration-[var(--transition-fast)]",
            "hover:border-[hsl(var(--color-border-hover))]",
            "focus:outline-none focus:border-[hsl(var(--color-border-focus))]",
            "focus:ring-2 focus:ring-[hsl(var(--color-brand)/0.15)]",
            error && "border-[hsl(var(--color-danger))]",
            className
          )}
          {...props}
        />
        {description && !error && (
          <p className="text-xs text-[hsl(var(--color-text-tertiary))]">
            {description}
          </p>
        )}
        {error && (
          <p className="text-xs text-[hsl(var(--color-danger))]">{error}</p>
        )}
      </div>
    );
  }
);
Input.displayName = "Input";
