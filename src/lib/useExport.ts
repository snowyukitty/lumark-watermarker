/* ============================================================
   Lumark — useExport
   Triggers the real Rust watermark batch and updates store.
   ============================================================ */
import { useCallback } from "react";
import { useLumarkStore } from "./store";
import { processBatch, revealInOs } from "./tauri";
import { translate } from "./i18n";
import type { ProcessingResult } from "./types";

export type ExportEligibility =
  | { ok: true }
  | { ok: false; reasonKey: string };

/**
 * Pure check: can the user start an export right now?
 *
 * - At least one image loaded
 * - At least one watermark active (visible text, image overlay, or hidden mark embed)
 * - Output directory is selected
 */
export function checkEligibility(
  imageCount: number,
  visibleMarkText: string,
  imageWatermarkEnabled: boolean,
  hiddenMarkActive: boolean,
  outputDir: string
): ExportEligibility {
  if (imageCount === 0) return { ok: false, reasonKey: "export.needImages" };
  if (!visibleMarkText.trim() && !imageWatermarkEnabled && !hiddenMarkActive)
    return { ok: false, reasonKey: "export.needWatermark" };
  if (!outputDir.trim())
    return { ok: false, reasonKey: "export.needFolder" };
  return { ok: true };
}

/**
 * Trim a long path for toast display so the message stays
 * readable in a corner card. Keeps the final folder name plus
 * up to one parent for context.
 */
function shortenFolder(p: string): string {
  if (!p) return p;
  const normalized = p.replace(/\\/g, "/").replace(/\/+$/, "");
  const parts = normalized.split("/");
  if (parts.length <= 2) return p;
  return `…/${parts.slice(-2).join("/")}`;
}

export function useExport() {
  const allImages = useLumarkStore((s) => s.images);
  const selectedPaths = useLumarkStore((s) => s.selectedPaths);
  const visibleConfig = useLumarkStore((s) => s.visibleConfig);
  const imageWatermarkConfig = useLumarkStore((s) => s.imageWatermarkConfig);
  const logoPath = useLumarkStore((s) => s.logoPath);
  const invisibleConfig = useLumarkStore((s) => s.invisibleConfig);
  const imageOverrides = useLumarkStore((s) => s.imageOverrides);
  const exportConfig = useLumarkStore((s) => s.exportConfig);
  const startExportRun = useLumarkStore((s) => s.startExportRun);
  const updateExportProgress = useLumarkStore((s) => s.updateExportProgress);
  const finishExportRun = useLumarkStore((s) => s.finishExportRun);
  const exportRun = useLumarkStore((s) => s.exportRun);
  const pushToast = useLumarkStore((s) => s.pushToast);
  const language = useLumarkStore((s) => s.settings.language);

  const images = selectedPaths.size > 0
    ? allImages.filter((img) => selectedPaths.has(img.path))
    : allImages;

  const hiddenMarkActive =
    invisibleConfig.enabled &&
    invisibleConfig.mode === "embed" &&
    !!invisibleConfig.hiddenMarkText.trim();

  const eligibility = checkEligibility(
    images.length,
    visibleConfig.visibleMarkText,
    imageWatermarkConfig.enabled,
    hiddenMarkActive,
    exportConfig.outputDir
  );

  const startExport = useCallback(async () => {
    if (!eligibility.ok || exportRun.active) return;
    const paths = images.map((img) => img.path);
    const outputDir = exportConfig.outputDir;
    startExportRun(paths.length);
    try {
      const hasAnyOverride = paths.some((p) => p in imageOverrides);

      let results: ProcessingResult[];
      if (!hasAnyOverride) {
        results = await processBatch(
          paths,
          visibleConfig,
          imageWatermarkConfig,
          imageWatermarkConfig.enabled && logoPath ? logoPath : null,
          invisibleConfig,
          exportConfig,
          (p) => updateExportProgress(p)
        );
      } else {
        results = [];
        for (let i = 0; i < paths.length; i++) {
          const p = paths[i];
          const effectiveConfig = p in imageOverrides
            ? { ...visibleConfig, ...imageOverrides[p] }
            : visibleConfig;
          const r = await processBatch(
            [p],
            effectiveConfig,
            imageWatermarkConfig,
            imageWatermarkConfig.enabled && logoPath ? logoPath : null,
            invisibleConfig,
            exportConfig,
          );
          results.push(...r);
          updateExportProgress({
            current: i + 1,
            total: paths.length,
            lastPath: p,
            lastOk: r[0]?.success ?? false,
          });
        }
      }
      // Defensive: if the command returns no results for a non-empty
      // input batch, that's a silent backend failure — surface it
      // instead of letting the UI look successful with no output.
      if (paths.length > 0 && results.length === 0) {
        const msg =
          "Export command returned no results. Check the tauri dev terminal for [lumark] logs.";
        finishExportRun([], msg);
        pushToast({
          kind: "error",
          message: translate(language, "toast.exportFailed", { error: msg }),
        });
        return;
      }
      finishExportRun(results);
      const okCount = results.filter((r) => r.success).length;
      const total = results.length;
      if (okCount === total) {
        const folder = shortenFolder(outputDir);
        pushToast({
          kind: "success",
          message: translate(
            language,
            okCount === 1 ? "toast.exportOne" : "toast.exportMany",
            { count: okCount, folder }
          ),
          action: {
            label: translate(language, "toast.showInFolder"),
            onClick: () => {
              revealInOs(outputDir).catch(() => {
                // Already surfaced via the existing Output page UI
                // if it really matters; toast action failure is a
                // dead end the user can't act on.
              });
            },
          },
        });
      } else {
        pushToast({
          kind: "error",
          message: translate(language, "toast.exportPartial", {
            ok: okCount,
            total,
          }),
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      finishExportRun([], msg);
      pushToast({
        kind: "error",
        message: translate(language, "toast.exportFailed", { error: msg }),
      });
    }
  }, [
    eligibility.ok,
    exportRun.active,
    allImages,
    selectedPaths,
    images,
    visibleConfig,
    imageWatermarkConfig,
    logoPath,
    invisibleConfig,
    imageOverrides,
    exportConfig,
    startExportRun,
    updateExportProgress,
    finishExportRun,
    pushToast,
    language,
  ]);

  return { eligibility, startExport, exportRun };
}
