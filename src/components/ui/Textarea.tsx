import React from "react";
import { cn } from "../../lib/utils";

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  description?: string;
  error?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, description, error, className, id, ...props }, ref) => {
    const inputId = id ?? label?.toLowerCase().replace(/\s/g, "-");

    return (
      <div className="flex min-w-0 flex-col gap-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="min-w-0 truncate text-xs font-semibold text-[hsl(var(--color-text-secondary))]"
          >
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          id={inputId}
          className={cn(
            "min-h-[82px] w-full min-w-0 resize-none rounded-[var(--radius-md)] px-3 py-2 text-sm leading-relaxed",
            "field-base text-[hsl(var(--color-text))]",
            "placeholder:text-[hsl(var(--color-text-tertiary))]",
            "transition-all duration-[var(--transition-fast)]",
            "hover:border-[hsl(var(--color-border-hover))]",
            "focus:outline-none focus:border-[hsl(var(--color-border-focus))] focus:bg-[hsl(var(--color-surface-elevated))]",
            "focus:ring-4 focus:ring-[hsl(var(--color-brand)/0.12)]",
            "disabled:cursor-not-allowed disabled:opacity-60",
            error && "border-[hsl(var(--color-danger))]",
            className
          )}
          {...props}
        />
        {description && !error && <p className="caption break-words">{description}</p>}
        {error && (
          <p className="text-xs text-[hsl(var(--color-danger))]">{error}</p>
        )}
      </div>
    );
  }
);

Textarea.displayName = "Textarea";
