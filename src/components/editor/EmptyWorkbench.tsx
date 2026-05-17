import React from "react";
import { useLumarkStore } from "../../lib/store";
import { Button } from "../ui/Button";
import { useImageImport } from "./useImageImport";
import {
  Eye,
  ImagePlus,
  Layers,
  ShieldCheck,
  Upload,
  Wand2,
} from "lucide-react";

const HELPERS = [
  {
    icon: <Eye size={16} />,
    title: "Surface watermark",
    text: "Add visible text for sharing, review, and identity checks.",
  },
  {
    icon: <ShieldCheck size={16} />,
    title: "Hidden mark beta",
    text: "Keep invisible watermark text separate and experimental.",
  },
  {
    icon: <Layers size={16} />,
    title: "Purpose presets",
    text: "Use tokens to prepare visible and hidden marks together.",
  },
];

export const EmptyWorkbench: React.FC = () => {
  const isDragging = useLumarkStore((s) => s.isDragging);
  const setSidebarPanel = useLumarkStore((s) => s.setSidebarPanel);
  const { openFiles } = useImageImport(true);

  return (
    <div className="relative flex h-full min-h-0 min-w-0 flex-1 items-center justify-center overflow-hidden px-5 py-6">
      {isDragging && (
        <div className="drag-overlay">
          <div className="flex flex-col items-center gap-3 animate-scale-in">
            <Upload size={48} className="text-[hsl(var(--color-brand))]" />
            <span className="text-lg font-semibold text-[hsl(var(--color-brand))]">
              Drop images here
            </span>
          </div>
        </div>
      )}

      <div className="empty-workbench-shell flex w-full max-w-[860px] flex-col items-center gap-5 animate-fade-in">
        <div className="empty-workbench-card w-full overflow-hidden rounded-[22px] border border-[hsl(var(--color-border-subtle))] bg-[hsl(var(--color-surface-elevated)/0.74)] shadow-[var(--shadow-lg)]">
          <div className="px-6 pb-7 pt-8 text-center min-[1440px]:px-10 min-[1440px]:pb-8 min-[1440px]:pt-10">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-[22px] border border-[hsl(var(--color-border-subtle))] bg-[hsl(var(--color-surface-muted)/0.64)] shadow-[var(--shadow-md)]">
              <ImagePlus
                size={28}
                className="text-[hsl(var(--color-brand))]"
                strokeWidth={1.7}
              />
            </div>

            <div className="mt-6 flex flex-col items-center gap-3">
              <div className="trust-chip">
                <span className="trust-dot" />
                Local-only / no upload
              </div>
              <h1 className="max-w-[620px] text-balance text-[30px] font-semibold leading-tight tracking-tight text-[hsl(var(--color-text))] min-[1440px]:text-[34px]">
                Start a private watermark workbench
              </h1>
              <p className="max-w-[560px] text-sm leading-6 text-[hsl(var(--color-text-secondary))]">
                Add images from this device. Lumark keeps file paths and
                metadata local, then opens the editor only when there is
                something to preview.
              </p>
            </div>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Button variant="primary" size="lg" onClick={openFiles}>
                <Upload size={16} />
                Browse files
              </Button>
              <Button
                variant="secondary"
                size="lg"
                onClick={() => setSidebarPanel("presets")}
              >
                <Wand2 size={16} />
                Choose preset
              </Button>
            </div>
          </div>
        </div>

        <div className="empty-helper-grid grid w-full grid-cols-3 gap-3">
          {HELPERS.map((item) => (
            <div
              key={item.title}
              className="section-card-muted min-w-0 p-4 transition-all duration-[var(--transition-fast)] hover:bg-[hsl(var(--color-surface-elevated)/0.62)]"
            >
              <div className="flex min-w-0 items-center gap-2 text-sm font-semibold text-[hsl(var(--color-text))]">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[hsl(var(--color-brand-subtle))] text-[hsl(var(--color-brand))]">
                  {item.icon}
                </span>
                <span className="truncate">{item.title}</span>
              </div>
              <p className="text-clamp-2 mt-2 text-xs leading-relaxed text-[hsl(var(--color-text-secondary))]">
                {item.text}
              </p>
            </div>
          ))}
        </div>

        <p className="text-xs font-medium text-[hsl(var(--color-text-tertiary))]">
          Images stay on your device.
        </p>
      </div>
    </div>
  );
};
