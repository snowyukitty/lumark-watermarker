/* ============================================================
   Lumark — Arrow keys inside a group
   One Tab stop per group, arrows move inside it (the WAI-ARIA
   "roving tabindex" pattern).
   ============================================================ */

/** Index to move to for `key` in a grid of `count` cells, or null when
 *  the key does nothing here. */
export function rovingIndex(
  key: string,
  index: number,
  count: number,
  columns: number
): number | null {
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[key];
  let next: number;
  if (key === "Home") next = 0;
  else if (key === "End") next = count - 1;
  else if (step !== undefined) next = index + step;
  else return null;
  return next >= 0 && next < count && next !== index ? next : null;
}
