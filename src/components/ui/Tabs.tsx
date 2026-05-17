import React from "react";
import { cn } from "../../lib/utils";

interface TabItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
}

interface TabsProps {
  items: TabItem[];
  activeId: string;
  onChange: (id: string) => void;
  className?: string;
}

export const Tabs: React.FC<TabsProps> = ({
  items,
  activeId,
  onChange,
  className,
}) => {
  return (
    <div
      className={cn(
        "flex items-center gap-1 p-1",
        "rounded-[var(--radius-md)] border border-[hsl(var(--color-border-subtle))]",
        "bg-[hsl(var(--color-surface-muted)/0.72)] shadow-[var(--shadow-inset)]",
        "min-w-0 overflow-hidden",
        className
      )}
    >
      {items.map((item) => (
        <button
          key={item.id}
          onClick={() => onChange(item.id)}
          className={cn(
            "flex min-w-0 flex-1 items-center justify-center gap-1.5",
            "h-8 rounded-[var(--radius-sm)] px-2 text-xs font-semibold min-[1440px]:px-2.5",
            "transition-all duration-[var(--transition-fast)]",
            "cursor-pointer",
            activeId === item.id
              ? "bg-[hsl(var(--color-surface-elevated))] text-[hsl(var(--color-text))] shadow-[var(--shadow-sm)]"
              : "text-[hsl(var(--color-text-tertiary))] hover:bg-[hsl(var(--color-surface-hover)/0.6)] hover:text-[hsl(var(--color-text-secondary))]"
          )}
        >
          {item.icon}
          <span className="truncate">{item.label}</span>
        </button>
      ))}
    </div>
  );
};
