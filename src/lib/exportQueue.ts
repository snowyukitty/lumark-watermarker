import type { ExportConfig, ImageWatermarkConfig, InvisibleWatermarkConfig, ProcessingResult, VisibleWatermarkConfig } from "./types";

export interface ExportSnapshot {
  items: { path: string; config: VisibleWatermarkConfig }[];
  imageWatermarkConfig: ImageWatermarkConfig;
  logoPath: string;
  invisibleConfig: InvisibleWatermarkConfig;
  exportConfig: ExportConfig;
}

export function effectiveFormat(config: ExportConfig, hidden: InvisibleWatermarkConfig) {
  return hidden.enabled && hidden.mode === "embed" && hidden.hiddenMarkText.trim()
    ? "png" : config.format;
}

/** Each completed result survives later exceptions. Cancellation is between images. */
export async function runExportQueue(
  snapshot: ExportSnapshot,
  process: (item: ExportSnapshot["items"][number]) => Promise<ProcessingResult[]>,
  cancelled: () => boolean,
  onResult: (result: ProcessingResult, processed: number) => void,
  cancelledMessage: string,
) {
  const results: ProcessingResult[] = [];
  let processed = 0;
  for (const item of snapshot.items) {
    let result: ProcessingResult;
    if (cancelled()) {
      result = { sourcePath: item.path, outputPath: "", success: false, cancelled: true, error: cancelledMessage };
    } else {
      try {
        const response = await process(item);
        if (response.length !== 1 || response[0].sourcePath !== item.path || (response[0].success && !response[0].outputPath)) {
          throw new Error("Export returned incomplete or mismatched results.");
        }
        result = response[0];
      } catch (error) {
        result = { sourcePath: item.path, outputPath: "", success: false, error: String(error) };
      }
      processed++;
    }
    results.push(result);
    onResult(result, processed);
  }
  return results;
}
