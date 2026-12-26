import React from "react";
import { cn } from "../../lib/utils";
import { useLumarkStore } from "../../lib/store";
import { useT } from "../../lib/i18n";
import type { SidebarPanel } from "../../lib/types";
import { Images, Layers, FolderOutput, Settings, Lock } from "lucide-react";

const NAV_ITEMS: { id: SidebarPanel; tKey: string; icon: React.ReactNode }[] = [
  { id: "workspace", tKey: "nav.workspace", icon: <Images size={16} strokeWidth={1.6} /> },
  { id: "presets", tKey: "nav.presets", icon: <Layers size={16} strokeWidth={1.6} /> },
  { id: "output", tKey: "nav.output", icon: <FolderOutput size={16} strokeWidth={1.6} /> },
  { id: "settings", tKey: "nav.settings", icon: <Settings size={16} strokeWidth={1.6} /> },
];

export const Sidebar: React.FC = () => {
  const activePanel = useLumarkStore((s) => s.sidebarPanel);
  const setPanel = useLumarkStore((s) => s.setSidebarPanel);
  const t = useT();

  return (
    <aside className="area-rail region-sunken flex h-full min-h-0 flex-col items-center justify-between divide-r py-4">
      {/* Brand mark + nav */}
      <div className="flex w-full flex-col items-center gap-6">
        <div className="drag-handle flex h-9 w-full items-center justify-center">
          <img className="brand-mark no-drag" src="/favicon.svg" alt="" draggable={false} />
        </div>

        <nav className="no-drag flex flex-col items-center gap-0.5">
          {NAV_ITEMS.map((item) => {
            const active = activePanel === item.id;
            return (
              <button
                key={item.id}
                type="button"
                // scripts/check-ui-overflow.mjs finds the pages by this.
                data-panel={item.id}
                aria-label={t(item.tKey)}
                aria-current={active ? "page" : undefined}
                onClick={() => setPanel(item.id)}
                className={cn(
                  "rail-item group",
                  active && "rail-item-active"
                )}
              >
                {item.icon}
                <span className="rail-tip" aria-hidden>{t(item.tKey)}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div
        className="no-drag flex h-8 w-8 items-center justify-center rounded-[var(--r-3)] text-[hsl(var(--color-text-4))]"
        title={t("nav.localOnly")}
      >
        <Lock size={12} strokeWidth={1.7} />
      </div>
    </aside>
  );
};
