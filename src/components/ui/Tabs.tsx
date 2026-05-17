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
        "flex min-w-0 items-center gap-4 border-b border-[hsl(var(--color-hairline))]",
        className
      )}
    >
      {items.map((item) => {
        const active = activeId === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            className={cn(
              "relative -mb-px flex min-w-0 items-center gap-1.5 px-0 pb-2 pt-1",
              "text-[12px] font-medium transition-colors duration-[var(--t-fast)]",
              "cursor-pointer focus-visible:outline-none",
              active
                ? "text-[hsl(var(--color-text))]"
                : "text-[hsl(var(--color-text-3))] hover:text-[hsl(var(--color-text-2))]"
            )}
          >
            {item.icon}
            <span className="truncate">{item.label}</span>
            {active && (
              <span className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-[hsl(var(--color-brand))]" />
            )}
          </button>
        );
      })}
    </div>
  );
};
