import React from "react";
import { ExportPanel } from "./ExportPanel";
import { Badge } from "../ui/Badge";
import { LockKeyhole } from "lucide-react";

export const OutputPage: React.FC = () => {
  return (
    <div className="mx-auto flex w-full max-w-[920px] flex-col gap-5 p-5 min-[1440px]:p-6">
      <div className="flex min-w-0 items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="section-label">Output</p>
          <h2 className="mt-1 text-[26px] font-semibold tracking-tight text-[hsl(var(--color-text))]">
            Export setup
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[hsl(var(--color-text-secondary))]">
            Choose output behavior now. Real rendering stays disabled until the
            export engine is implemented.
          </p>
        </div>
        <Badge className="shrink-0">Milestone B</Badge>
      </div>

      <div className="section-card-muted flex min-w-0 items-start gap-3 p-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[hsl(var(--color-brand-subtle))] text-[hsl(var(--color-brand))]">
          <LockKeyhole size={16} />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[hsl(var(--color-text))]">
            Export is intentionally unavailable in v0.1 UI work.
          </p>
          <p className="caption mt-1 break-words">
            This page configures the future flow without claiming files can be
            processed yet.
          </p>
        </div>
      </div>

      <div className="max-w-[560px]">
        <ExportPanel showIntro={false} />
      </div>
    </div>
  );
};
