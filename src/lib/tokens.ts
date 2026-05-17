/* ============================================================
   Lumark — Token Replacement Engine
   Replaces {purpose}, {platform}, {name}, {handle}, {date}
   ============================================================ */
import type { TokenField, TokenValues } from "./types";

/**
 * All available token fields with display metadata.
 */
export const TOKEN_DEFINITIONS: Record<
  TokenField,
  { label: string; labelZh: string; placeholder: string }
> = {
  purpose: {
    label: "Purpose",
    labelZh: "用途",
    placeholder: "e.g. 身份驗證 / ID Verification",
  },
  platform: {
    label: "Platform",
    labelZh: "平台",
    placeholder: "e.g. Facebook / 蝦皮",
  },
  name: {
    label: "Name",
    labelZh: "姓名",
    placeholder: "e.g. 王小明",
  },
  handle: {
    label: "Handle / ID",
    labelZh: "帳號",
    placeholder: "e.g. @lumark_user",
  },
  date: {
    label: "Date",
    labelZh: "日期",
    placeholder: "YYYY-MM-DD",
  },
};

/**
 * Default token values. Date defaults to today.
 */
export function getDefaultTokenValues(): TokenValues {
  const today = new Date().toISOString().split("T")[0];
  return {
    purpose: "",
    platform: "",
    name: "",
    handle: "",
    date: today,
  };
}

/**
 * Replace all tokens in a template string with actual values.
 * Unknown tokens are left as-is.
 */
export function replaceTokens(
  template: string,
  values: TokenValues
): string {
  return template.replace(/\{(\w+)\}/g, (match, key) => {
    if (key in values) {
      const val = values[key as TokenField];
      return val || match; // leave token if value is empty
    }
    return match;
  });
}

/**
 * Extract token fields used in a template string.
 */
export function extractTokenFields(template: string): TokenField[] {
  const fields = new Set<TokenField>();
  const regex = /\{(\w+)\}/g;
  let match;
  while ((match = regex.exec(template)) !== null) {
    if (match[1] in TOKEN_DEFINITIONS) {
      fields.add(match[1] as TokenField);
    }
  }
  return Array.from(fields);
}
