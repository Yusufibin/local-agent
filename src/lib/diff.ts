export type DiffLineKind = "add" | "del" | "hunk" | "meta" | "ctx";
export type DiffLine = { kind: DiffLineKind; text: string };

/** Classify unified-diff lines for colouring. */
export function diffLines(text: string): DiffLine[] {
  const lines = text.replace(/\n$/, "").split("\n");
  return lines.map((text) => {
    if (/^(\+\+\+|---)( |$)/.test(text) || /^(diff |index |new file|deleted file|similarity|rename )/.test(text)) {
      return { kind: "meta", text };
    }
    if (text.startsWith("@@")) return { kind: "hunk", text };
    if (text.startsWith("+")) return { kind: "add", text };
    if (text.startsWith("-")) return { kind: "del", text };
    return { kind: "ctx", text };
  });
}

/** Count added / removed lines, ignoring file headers. */
export function diffStats(text: string): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  for (const l of diffLines(text)) {
    if (l.kind === "add") added++;
    else if (l.kind === "del") removed++;
  }
  return { added, removed };
}
