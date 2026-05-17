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
        "area-sidebar flex h-full min-h-0 flex-col",
        "w-[var(--sidebar-width)] min-w-[var(--sidebar-width)]",
        "zone-surface bg-[hsl(var(--color-sidebar)/0.82)]"
      )}
    >
      {/* Logo */}
      <div className="drag-handle flex h-[82px] shrink-0 items-center gap-3 px-4">
        <div className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-gradient-to-br from-[hsl(var(--color-brand)/0.95)] to-[hsl(var(--color-brand-active))] shadow-[var(--shadow-brand)]">
          <Sparkles size={17} className="text-white" />
        </div>
        <div className="flex min-w-0 flex-col">
          <span className="text-[15px] font-semibold tracking-tight text-[hsl(var(--color-text))]">
            Lumark
          </span>
          <span className="mt-0.5 text-[11px] font-medium text-[hsl(var(--color-text-tertiary))]">
            v0.1 - local-first
          </span>
        </div>
      </div>

      {/* Navigation */}
      <nav className="no-drag flex min-h-0 flex-1 flex-col gap-1 px-3">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            onClick={() => setPanel(item.id)}
            className={cn(
              "group relative flex h-11 w-full min-w-0 items-center gap-2.5 rounded-[var(--radius-lg)] px-3",
              "cursor-pointer text-sm font-semibold transition-all duration-[var(--transition-fast)]",
              activePanel === item.id
                ? "bg-[hsl(var(--color-surface-elevated)/0.92)] text-[hsl(var(--color-text))] shadow-[var(--shadow-sm)]"
                : "text-[hsl(var(--color-text-secondary))] hover:bg-[hsl(var(--color-surface-hover)/0.66)] hover:text-[hsl(var(--color-text))]"
            )}
          >
            {activePanel === item.id && (
              <span className="absolute left-1 top-1/2 h-5 w-1 -translate-y-1/2 rounded-full bg-[hsl(var(--color-brand))]" />
            )}
            <span
              className={cn(
                "flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-md)] transition-colors",
                activePanel === item.id
                  ? "bg-[hsl(var(--color-brand-subtle))] text-[hsl(var(--color-brand))]"
                  : "text-[hsl(var(--color-text-tertiary))] group-hover:text-[hsl(var(--color-brand))]"
              )}
            >
              {item.icon}
            </span>
            <span className="min-w-0 truncate">{item.label}</span>
          </button>
        ))}
      </nav>

      {/* Privacy footer */}
      <div className="no-drag shrink-0 p-3">
        <div className="section-card-muted p-3">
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
