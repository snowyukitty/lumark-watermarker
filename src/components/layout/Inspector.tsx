import React from "react";
import { cn } from "../../lib/utils";
import { useLumarkStore } from "../../lib/store";
import { Tabs } from "../ui/Tabs";
import { VisibleWatermarkPanel } from "../watermark/VisibleWatermarkPanel";
import { InvisibleWatermarkPanel } from "../watermark/InvisibleWatermarkPanel";
import { ExportPanel } from "../export/ExportPanel";
import type { InspectorTab } from "../../lib/types";
import { Type, Eye, Download } from "lucide-react";

const TAB_ITEMS = [
  { id: "visible" as const, label: "Visible", icon: <Type size={12} /> },
  { id: "invisible" as const, label: "Hidden", icon: <Eye size={12} /> },
  { id: "export" as const, label: "Export", icon: <Download size={12} /> },
];

export const Inspector: React.FC = () => {
  const activeTab = useLumarkStore((s) => s.inspectorTab);
  const setTab = useLumarkStore((s) => s.setInspectorTab);
  const title =
    activeTab === "visible"
      ? "Visible watermark"
      : activeTab === "invisible"
        ? "Invisible beta"
        : "Export setup";

  return (
    <aside
      className={cn(
        "area-inspector flex h-full min-h-0 flex-col",
        "w-[var(--inspector-width)] min-w-[var(--inspector-width)]",
        "zone-surface overflow-hidden bg-[hsl(var(--color-inspector)/0.86)]"
      )}
    >
      {/* Header */}
      <div className="flex shrink-0 flex-col gap-3 border-b border-[hsl(var(--color-border-subtle))] px-3.5 py-3.5 min-[1440px]:px-4 min-[1440px]:py-4">
        <div className="flex items-center justify-between">
          <div className="min-w-0">
            <p className="section-label">Inspector</p>
            <h2 className="mt-1 truncate text-[17px] font-semibold tracking-tight text-[hsl(var(--color-text))]">
              {title}
            </h2>
          </div>
        </div>
        <Tabs
          items={TAB_ITEMS}
          activeId={activeTab}
          onChange={(id) => setTab(id as InspectorTab)}
          className="w-full"
        />
      </div>

      {/* Content */}
      <div className="desktop-scroll flex-1 overflow-x-hidden">
        {activeTab === "visible" && <VisibleWatermarkPanel />}
        {activeTab === "invisible" && <InvisibleWatermarkPanel />}
        {activeTab === "export" && <ExportPanel />}
      </div>
    </aside>
  );
};
