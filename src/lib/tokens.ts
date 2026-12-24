/* ============================================================
   Lumark — Token Replacement Engine
   Replaces {purpose}, {platform}, {name}, {handle}, {date}
   ============================================================ */
import type { TokenField, TokenValues } from "./types";

export const TOKEN_FIELDS: TokenField[] = ["purpose", "platform", "name", "handle", "date"];

const TOKEN = new RegExp(`\\{(${TOKEN_FIELDS.join("|")})\\}`, "g");

/** Today in the user's own time zone. `toISOString` would give
 *  yesterday's date until 09:00 in Tokyo. */
export function today(now = new Date()): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

export function getDefaultTokenValues(): TokenValues {
  return { purpose: "", platform: "", name: "", handle: "", date: today() };
}

/** Fill in the tokens. A token without a value stays visible as
 *  `{name}`, or becomes `blank` when that is given. */
export function replaceTokens(
  template: string,
  values: TokenValues,
  blank?: string
): string {
  return template.replace(
    TOKEN,
    (token, field: TokenField) => values[field].trim() || (blank ?? token)
  );
}

/** Tokens in `text`, each once, in order of appearance. */
export function tokensIn(text: string): TokenField[] {
  return [...new Set(Array.from(text.matchAll(TOKEN), (m) => m[1] as TokenField))];
}
