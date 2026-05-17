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
  ShieldCheck,
} from "lucide-react";

const NAV_ITEMS: { id: SidebarPanel; label: string; icon: React.ReactNode }[] = [
  { id: "workspace", label: "Workspace", icon: <Images size={16} /> },
  { id: "presets", label: "Presets", icon: <Layers size={16} /> },
  { id: "output", label: "Output", icon: <FolderOutput size={16} /> },
  { id: "settings", label: "Settings", icon: <Settings size={16} /> },
];

export const Sidebar: React.FC = () => {
  const activePanel = useLumarkStore((s) => s.sidebarPanel);
  const setPanel = useLumarkStore((s) => s.setSidebarPanel);

  return (
    <aside
      className={cn(
        "flex h-full flex-col",
        "w-[var(--sidebar-width)] min-w-[var(--sidebar-width)]",
        "rounded-[var(--radius-xl)] border border-[hsl(var(--color-border-subtle))]",
        "bg-[hsl(var(--color-sidebar)/0.78)] shadow-[var(--shadow-md)] backdrop-blur-xl"
      )}
    >
      {/* Logo */}
      <div className="drag-handle flex h-[76px] items-center gap-3 px-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-lg)] bg-gradient-to-br from-[hsl(var(--color-brand)/0.95)] to-[hsl(var(--color-brand-active))] shadow-[var(--shadow-brand)]">
          <Sparkles size={17} className="text-white" />
        </div>
        <div className="flex min-w-0 flex-col">
          <span className="text-[15px] font-semibold tracking-tight text-[hsl(var(--color-text))]">
            Lumark
          </span>
          <span className="mt-0.5 text-[11px] font-medium text-[hsl(var(--color-text-tertiary))]">
            v0.1 local-first preview
          </span>
        </div>
      </div>

      {/* Navigation */}
      <nav className="no-drag flex flex-1 flex-col gap-1.5 px-3">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            onClick={() => setPanel(item.id)}
            className={cn(
              "group flex h-10 w-full items-center gap-2.5 rounded-[var(--radius-md)] px-3",
              "text-sm font-semibold transition-all duration-[var(--transition-fast)]",
              "cursor-pointer",
              activePanel === item.id
                ? "bg-[hsl(var(--color-surface-elevated))] text-[hsl(var(--color-text))] shadow-[var(--shadow-sm)]"
                : "text-[hsl(var(--color-text-secondary))] hover:bg-[hsl(var(--color-surface-hover)/0.72)] hover:text-[hsl(var(--color-text))]"
            )}
          >
            <span
              className={cn(
                "flex h-6 w-6 items-center justify-center rounded-[var(--radius-sm)] transition-colors",
                activePanel === item.id
                  ? "bg-[hsl(var(--color-brand-subtle))] text-[hsl(var(--color-brand))]"
                  : "text-[hsl(var(--color-text-tertiary))] group-hover:text-[hsl(var(--color-brand))]"
              )}
            >
              {item.icon}
            </span>
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {/* Privacy footer */}
      <div className="no-drag p-3">
        <div className="soft-panel p-3">
          <div className="flex items-center gap-2 text-[12px] font-semibold text-[hsl(var(--color-text-secondary))]">
            <ShieldCheck size={14} className="text-[hsl(var(--color-success))]" />
            Local-only
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-[hsl(var(--color-text-tertiary))]">
            Files stay on this device. No cloud upload, no account.
          </p>
        </div>
      </div>
    </aside>
  );
};
