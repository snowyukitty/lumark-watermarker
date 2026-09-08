import type { WatermarkProfile } from "./tauri";

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid profile object");
  return value as Record<string, unknown>;
}
function number(value: unknown, min: number, max: number, integer = true) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value)))
    throw new Error("Invalid numeric profile setting");
}
function position(value: unknown) {
  if (typeof value === "string" && ["top-left", "top-center", "top-right", "center-left", "center", "center-right", "bottom-left", "bottom-center", "bottom-right"].includes(value)) return;
  const custom = record(record(value).custom);
  number(custom.x, -10, 10, false); number(custom.y, -10, 10, false);
}
function text(value: unknown) {
  if (typeof value !== "string") throw new Error("Invalid text profile setting");
}
function boolean(value: unknown) {
  if (typeof value !== "boolean") throw new Error("Invalid boolean profile setting");
}
function color(value: unknown) {
  if (typeof value !== "string" || !/^#?(?:[\da-f]{3}|[\da-f]{6})$/i.test(value)) throw new Error("Invalid profile color");
}

/** Validate completely before the store is mutated. Migrate pre-versioned profiles. */
export function validateProfile(value: unknown): WatermarkProfile {
  const raw = record(value);
  if ((raw.version ?? 1) !== 1) throw new Error("Unsupported profile version");
  text(raw.name); text(raw.logoPath ?? "");
  const visible: Record<string, unknown> = { strokeWidth: 0, strokeColor: "#000000", strokeOpacity: 100, tile: { enabled: false, spacing: 200 }, ...record(raw.visibleConfig) };
  text(visible.visibleMarkText);
  if (new TextEncoder().encode(visible.visibleMarkText as string).length > 4096) throw new Error("Profile watermark text is too long");
  number(visible.fontSize, 1, 1000); number(visible.opacity, 0, 100);
  number(visible.rotation, -180, 180, false); number(visible.margin, 0, 1000);
  number(visible.strokeWidth, 0, 8); number(visible.strokeOpacity, 0, 100);
  position(visible.position); color(visible.color); color(visible.strokeColor);
  const tile = record(visible.tile); boolean(tile.enabled); number(tile.spacing, 10, 2000);
  const logo = record(raw.imageWatermarkConfig);
  boolean(logo.enabled); number(logo.scale, 1, 500); number(logo.opacity, 0, 100);
  number(logo.margin, 0, 1000); position(logo.position);
  const hidden = record(raw.invisibleConfig);
  boolean(hidden.enabled); text(hidden.hiddenMarkText);
  if (hidden.mode !== "embed" && hidden.mode !== "extract") throw new Error("Invalid hidden mark mode");
  const tokens = record(raw.tokenValues);
  for (const key of ["purpose", "platform", "name", "handle", "date"]) text(tokens[key]);
  return { ...raw, version: 1, logoPath: raw.logoPath ?? "", visibleConfig: visible } as unknown as WatermarkProfile;
}
