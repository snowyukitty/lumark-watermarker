import React from "react";
import { cn } from "../../lib/utils";
import { useLumarkStore } from "../../lib/store";
import type { SidebarPanel } from "../../lib/types";
import {
  Images,
  Layers,
  FolderOutput,
  Settings,
  Sparkles,
} from "lucide-react";

const NAV_ITEMS: { id: SidebarPanel; label: string; icon: React.ReactNode }[] = [
  { id: "workspace", label: "Workspace", icon: <Images size={18} /> },
  { id: "presets", label: "Presets", icon: <Layers size={18} /> },
  { id: "output", label: "Output", icon: <FolderOutput size={18} /> },
  { id: "settings", label: "Settings", icon: <Settings size={18} /> },
];

export const Sidebar: React.FC = () => {
  const activePanel = useLumarkStore((s) => s.sidebarPanel);
  const setPanel = useLumarkStore((s) => s.setSidebarPanel);

  return (
    <aside
      className={cn(
        "flex flex-col h-full",
        "w-[var(--sidebar-width)] min-w-[var(--sidebar-width)]",
        "bg-[hsl(var(--color-surface))]",
        "border-r border-[hsl(var(--color-border))]"
      )}
    >
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-5 h-[var(--header-height)] border-b border-[hsl(var(--color-border))]">
        <div className="flex items-center justify-center w-7 h-7 rounded-[var(--radius-md)] bg-gradient-to-br from-indigo-500 to-violet-600 shadow-[var(--shadow-sm)]">
          <Sparkles size={14} className="text-white" />
        </div>
        <div className="flex flex-col">
          <span className="text-sm font-bold tracking-tight text-[hsl(var(--color-text))]">
            Lumark
          </span>
          <span className="text-[10px] text-[hsl(var(--color-text-tertiary))] leading-none">
            v0.1 · Local-first
          </span>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 flex flex-col gap-0.5 p-2">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            onClick={() => setPanel(item.id)}
            className={cn(
              "flex items-center gap-2.5 w-full px-3 py-2 rounded-[var(--radius-md)]",
              "text-sm font-medium transition-all duration-[var(--transition-fast)]",
              "cursor-pointer",
              activePanel === item.id
                ? "bg-[hsl(var(--color-brand-subtle))] text-[hsl(var(--color-brand))]"
                : "text-[hsl(var(--color-text-secondary))] hover:bg-[hsl(var(--color-surface-hover))] hover:text-[hsl(var(--color-text))]"
            )}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </nav>

      {/* Privacy footer */}
      <div className="px-4 py-3 border-t border-[hsl(var(--color-border))]">
        <div className="flex items-center gap-1.5">
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          <span className="text-[10px] text-[hsl(var(--color-text-tertiary))]">
            Local-first · Privacy-first
          </span>
        </div>
      </div>
    </aside>
  );
};
