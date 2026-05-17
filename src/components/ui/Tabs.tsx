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
        "flex items-center gap-0.5 p-0.5",
        "bg-[hsl(var(--color-bg-secondary))] rounded-[var(--radius-md)]",
        className
      )}
    >
      {items.map((item) => (
        <button
          key={item.id}
          onClick={() => onChange(item.id)}
          className={cn(
            "flex-1 flex items-center justify-center gap-1.5",
            "h-7 px-3 text-xs font-medium rounded-[calc(var(--radius-md)-2px)]",
            "transition-all duration-[var(--transition-fast)]",
            "cursor-pointer",
            activeId === item.id
              ? "bg-[hsl(var(--color-surface))] text-[hsl(var(--color-text))] shadow-[var(--shadow-xs)]"
              : "text-[hsl(var(--color-text-tertiary))] hover:text-[hsl(var(--color-text-secondary))]"
          )}
        >
          {item.icon}
          {item.label}
        </button>
      ))}
    </div>
  );
};
