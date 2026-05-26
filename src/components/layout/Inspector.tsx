import React from "react";
import { VisibleWatermarkPanel } from "../watermark/VisibleWatermarkPanel";
import { ImageWatermarkPanel } from "../watermark/ImageWatermarkPanel";
import { InvisibleWatermarkPanel } from "../watermark/InvisibleWatermarkPanel";
import { useT } from "../../lib/i18n";

export const Inspector: React.FC = () => {
  const t = useT();
  return (
    <aside className="area-inspector region glass-panel flex h-full min-h-0 flex-col divide-l anim-scale-in">
      <div className="flex shrink-0 flex-col gap-1 px-5 pb-4 pt-5">
        <span className="t-kicker">{t("inspector.kicker")}</span>
        <h2 className="t-h1">{t("inspector.title")}</h2>
      </div>

      <div className="scroll-y min-h-0 flex-1">
        <VisibleWatermarkPanel />
        <ImageWatermarkPanel />
        <InvisibleWatermarkPanel />
      </div>
    </aside>
  );
};
