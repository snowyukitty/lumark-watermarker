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
        "zone-surface overflow-hidden bg-[hsl(var(--color-sidebar)/0.82)]"
      )}
    >
      {/* Logo */}
      <div className="sidebar-brand drag-handle flex h-[74px] shrink-0 items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-gradient-to-br from-[hsl(var(--color-brand)/0.95)] to-[hsl(var(--color-brand-active))] shadow-[var(--shadow-brand)]">
          <Sparkles size={17} className="text-white" />
        </div>
        <div className="sidebar-brand-text min-w-0 flex-col">
          <span className="text-[15px] font-semibold tracking-tight text-[hsl(var(--color-text))]">
            Lumark
          </span>
          <span className="mt-0.5 block truncate text-[11px] font-medium text-[hsl(var(--color-text-tertiary))]">
            v0.1 local-first
          </span>
        </div>
      </div>

      {/* Navigation */}
      <nav className="sidebar-nav no-drag flex min-h-0 flex-1 flex-col gap-1">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            onClick={() => setPanel(item.id)}
            title={item.label}
            className={cn(
              "sidebar-nav-item group relative flex h-11 w-full min-w-0 items-center gap-2.5 rounded-[var(--radius-lg)]",
              "cursor-pointer text-sm font-semibold transition-all duration-[var(--transition-fast)]",
              activePanel === item.id
                ? "bg-[hsl(var(--color-surface-elevated)/0.92)] text-[hsl(var(--color-text))] shadow-[var(--shadow-sm)]"
                : "text-[hsl(var(--color-text-secondary))] hover:bg-[hsl(var(--color-surface-hover)/0.66)] hover:text-[hsl(var(--color-text))]"
            )}
          >
            {activePanel === item.id && (
              <span className="absolute left-1 top-1/2 h-5 w-1 -translate-y-1/2 rounded-full bg-[hsl(var(--color-brand))] shadow-[0_0_12px_hsl(var(--color-brand)/0.26)]" />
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
            <span className="sidebar-label min-w-0 truncate">{item.label}</span>
          </button>
        ))}
      </nav>

      {/* Privacy footer */}
      <div className="sidebar-local no-drag flex shrink-0">
        <div className="section-card-muted w-full min-w-0 p-2.5">
          <div className="flex min-w-0 items-center justify-center gap-2 text-[12px] font-semibold text-[hsl(var(--color-text-secondary))] min-[1367px]:justify-start">
            <ShieldCheck
              size={15}
              className="shrink-0 text-[hsl(var(--color-success))]"
            />
            <span className="sidebar-label truncate">Local-only</span>
          </div>
          <p className="sidebar-footer-copy mt-1.5 text-[11px] leading-relaxed text-[hsl(var(--color-text-tertiary))]">
            Files stay on this device. No cloud upload, no account.
          </p>
        </div>
      </div>
    </aside>
  );
};
