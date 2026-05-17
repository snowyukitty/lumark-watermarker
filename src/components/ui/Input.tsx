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
      <div className="flex min-w-0 flex-col gap-1.5">
        {label && (
          <label htmlFor={inputId} className="t-label min-w-0 truncate">
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          className={cn(
            "field-surface h-9 w-full min-w-0 rounded-[var(--r-3)] px-3 text-[13px]",
            "text-[hsl(var(--color-text))] placeholder:text-[hsl(var(--color-text-4))]",
            "focus:outline-none disabled:opacity-55 disabled:cursor-not-allowed",
            error && "border-[hsl(var(--color-danger))]",
            className
          )}
          {...props}
        />
        {description && !error && (
          <p className="t-meta break-words">{description}</p>
        )}
        {error && (
          <p className="text-[12px] text-[hsl(var(--color-danger))]">{error}</p>
        )}
      </div>
    );
  }
);
Input.displayName = "Input";
