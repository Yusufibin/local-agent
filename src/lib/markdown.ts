/**
 * Minimal, dependency-free Markdown parser for assistant messages.
 *
 * It produces a plain token tree that Svelte renders with regular elements —
 * never `{@html}` — so model output cannot inject markup or scripts into the
 * webview. Only the subset that coding agents actually emit is supported:
 * headings, paragraphs, fenced/indented code, lists (nested by indentation),
 * blockquotes, tables, horizontal rules and common inline styles.
 */

export type Inline =
  | { type: "text"; text: string }
  | { type: "code"; text: string }
  | { type: "strong"; children: Inline[] }
  | { type: "em"; children: Inline[] }
  | { type: "del"; children: Inline[] }
  | { type: "link"; href: string; children: Inline[] }
  | { type: "br" };

export type ListItem = { children: Block[]; checked: boolean | null };

export type Block =
  | { type: "heading"; level: number; children: Inline[] }
  | { type: "paragraph"; children: Inline[] }
  | { type: "code"; lang: string; text: string }
  | { type: "list"; ordered: boolean; start: number; items: ListItem[] }
  | { type: "blockquote"; children: Block[] }
  | { type: "table"; align: ("left" | "center" | "right" | null)[]; head: Inline[][]; rows: Inline[][][] }
  | { type: "hr" };

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([^`\s]*)[^`]*$/;
const HEADING = /^ {0,3}(#{1,6})(?:\s+(.*?))?\s*#*\s*$/;
const HR = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/;
const LIST_ITEM = /^( *)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const QUOTE = /^ {0,3}>\s?(.*)$/;
const TABLE_SEP = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

/** Only these schemes are rendered as links; anything else stays plain text. */
export function safeHref(href: string): string | null {
  const h = href.trim();
  return /^(https?:|mailto:)/i.test(h) ? h : null;
}

export function parseMarkdown(source: string): Block[] {
  return parseBlocks(source.replace(/\r\n?/g, "\n").split("\n"));
}

function isBlank(line: string): boolean {
  return line.trim() === "";
}

function startsBlock(line: string): boolean {
  return (
    FENCE.test(line) ||
    HEADING.test(line) ||
    HR.test(line) ||
    QUOTE.test(line) ||
    LIST_ITEM.test(line)
  );
}

function splitRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  const cells: string[] = [];
  let cur = "";
  let inCode = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "\\" && s[i + 1] === "|") {
      cur += "|";
      i++;
    } else if (ch === "`") {
      inCode = !inCode;
      cur += ch;
    } else if (ch === "|" && !inCode) {
      cells.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

function parseBlocks(lines: string[]): Block[] {
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (isBlank(line)) {
      i++;
      continue;
    }

    const fence = FENCE.exec(line);
    if (fence) {
      const marker = fence[1];
      const body: string[] = [];
      i++;
      while (i < lines.length) {
        const l = lines[i];
        if (l.trim().startsWith(marker[0].repeat(marker.length)) && l.trim().replace(/[`~]/g, "") === "") break;
        body.push(l);
        i++;
      }
      i++; // closing fence (or EOF while streaming)
      blocks.push({ type: "code", lang: fence[2] ?? "", text: body.join("\n") });
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      blocks.push({ type: "heading", level: heading[1].length, children: parseInline(heading[2] ?? "") });
      i++;
      continue;
    }

    if (HR.test(line)) {
      blocks.push({ type: "hr" });
      i++;
      continue;
    }

    if (QUOTE.test(line)) {
      const body: string[] = [];
      while (i < lines.length && !isBlank(lines[i])) {
        const m = QUOTE.exec(lines[i]);
        body.push(m ? m[1] : lines[i]);
        i++;
      }
      blocks.push({ type: "blockquote", children: parseBlocks(body) });
      continue;
    }

    const item = LIST_ITEM.exec(line);
    if (item) {
      const { block, next } = parseList(lines, i);
      blocks.push(block);
      i = next;
      continue;
    }

    if (/^( {4}|\t)/.test(line)) {
      const body: string[] = [];
      while (i < lines.length && (/^( {4}|\t)/.test(lines[i]) || isBlank(lines[i]))) {
        body.push(lines[i].replace(/^( {4}|\t)/, ""));
        i++;
      }
      while (body.length && isBlank(body[body.length - 1])) body.pop();
      blocks.push({ type: "code", lang: "", text: body.join("\n") });
      continue;
    }

    if (line.includes("|") && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1]) && lines[i + 1].includes("-")) {
      const head = splitRow(line);
      const align = splitRow(lines[i + 1]).map((c) => {
        const l = c.startsWith(":");
        const r = c.endsWith(":");
        return l && r ? "center" : r ? "right" : l ? "left" : null;
      });
      i += 2;
      const rows: Inline[][][] = [];
      while (i < lines.length && !isBlank(lines[i]) && lines[i].includes("|")) {
        const cells = splitRow(lines[i]);
        rows.push(head.map((_, c) => parseInline(cells[c] ?? "")));
        i++;
      }
      blocks.push({ type: "table", align, head: head.map((h) => parseInline(h)), rows });
      continue;
    }

    const para: string[] = [];
    while (i < lines.length && !isBlank(lines[i]) && (para.length === 0 || !startsBlock(lines[i]))) {
      para.push(lines[i]);
      i++;
    }
    blocks.push({ type: "paragraph", children: parseInline(para.join("\n")) });
  }
  return blocks;
}

function parseList(lines: string[], start: number): { block: Block; next: number } {
  const first = LIST_ITEM.exec(lines[start])!;
  const baseIndent = first[1].length;
  const ordered = /\d/.test(first[2]);
  const items: ListItem[] = [];
  let i = start;
  while (i < lines.length) {
    const m = LIST_ITEM.exec(lines[i]);
    if (!m || m[1].length !== baseIndent || /\d/.test(m[2]) !== ordered) break;
    const contentIndent = m[1].length + m[2].length + 1;
    const body: string[] = [m[3]];
    i++;
    while (i < lines.length) {
      const l = lines[i];
      if (isBlank(l)) {
        const nextLine = lines[i + 1];
        if (nextLine !== undefined && nextLine.length - nextLine.trimStart().length > baseIndent) {
          body.push("");
          i++;
          continue;
        }
        break;
      }
      const indent = l.length - l.trimStart().length;
      const sibling = LIST_ITEM.exec(l);
      if (sibling && sibling[1].length <= baseIndent) break;
      if (indent <= baseIndent && startsBlock(l)) break;
      body.push(indent >= contentIndent ? l.slice(contentIndent) : l.trimStart());
      i++;
    }
    let checked: boolean | null = null;
    const task = /^\[([ xX])\]\s+/.exec(body[0]);
    if (task) {
      checked = task[1] !== " ";
      body[0] = body[0].slice(task[0].length);
    }
    items.push({ children: parseBlocks(body), checked });
    if (i < lines.length && isBlank(lines[i])) {
      const after = lines[i + 1];
      const am = after !== undefined ? LIST_ITEM.exec(after) : null;
      if (am && am[1].length === baseIndent) i++;
    }
  }
  return {
    block: { type: "list", ordered, start: ordered ? parseInt(first[2], 10) : 1, items },
    next: i,
  };
}

/** Inline parser: code spans, links, strong, emphasis, strikethrough, hard breaks and bare URLs. */
export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  let buf = "";
  const flush = () => {
    if (buf) out.push({ type: "text", text: buf });
    buf = "";
  };
  let i = 0;
  while (i < src.length) {
    const ch = src[i];

    if (ch === "\\" && i + 1 < src.length && /[\\`*_{}[\]()#+\-.!|~<>]/.test(src[i + 1])) {
      buf += src[i + 1];
      i += 2;
      continue;
    }

    if (ch === "`") {
      let ticks = 1;
      while (src[i + ticks] === "`") ticks++;
      const marker = "`".repeat(ticks);
      const end = src.indexOf(marker, i + ticks);
      if (end !== -1) {
        flush();
        let text = src.slice(i + ticks, end).replace(/\n/g, " ");
        if (/^ .* $/.test(text)) text = text.slice(1, -1);
        out.push({ type: "code", text });
        i = end + ticks;
        continue;
      }
      buf += marker;
      i += ticks;
      continue;
    }

    if (ch === "[") {
      const close = findClosing(src, i, "[", "]");
      if (close !== -1 && src[close + 1] === "(") {
        const paren = findClosing(src, close + 1, "(", ")");
        if (paren !== -1) {
          const label = src.slice(i + 1, close);
          const target = src.slice(close + 2, paren).trim().split(/\s+/)[0] ?? "";
          const href = safeHref(target.replace(/^<|>$/g, ""));
          flush();
          if (href) out.push({ type: "link", href, children: parseInline(label) });
          else out.push(...parseInline(label));
          i = paren + 1;
          continue;
        }
      }
    }

    if ((ch === "h" || ch === "H") && /^https?:\/\//i.test(src.slice(i, i + 8)) && !/[\w/]/.test(src[i - 1] ?? "")) {
      const m = /^https?:\/\/[^\s<>()`]+/i.exec(src.slice(i));
      if (m) {
        const url = m[0].replace(/[.,;:!?'"]+$/, "");
        flush();
        out.push({ type: "link", href: url, children: [{ type: "text", text: url }] });
        i += url.length;
        continue;
      }
    }

    if (ch === "~" && src[i + 1] === "~") {
      const end = src.indexOf("~~", i + 2);
      if (end > i + 2) {
        flush();
        out.push({ type: "del", children: parseInline(src.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }

    if (ch === "*" || ch === "_") {
      const double = src[i + 1] === ch;
      const marker = double ? ch + ch : ch;
      const prev = src[i - 1] ?? " ";
      const nextCh = src[i + marker.length] ?? " ";
      const intraword = ch === "_" && /\w/.test(prev);
      if (!intraword && !/\s/.test(nextCh)) {
        const end = findEmphasisEnd(src, i + marker.length, marker);
        if (end !== -1) {
          flush();
          const children = parseInline(src.slice(i + marker.length, end));
          out.push(double ? { type: "strong", children } : { type: "em", children });
          i = end + marker.length;
          continue;
        }
      }
    }

    if (ch === "\n") {
      if (/ {2,}$/.test(buf) || buf.endsWith("\\")) {
        buf = buf.replace(/( {2,}|\\)$/, "");
        flush();
        out.push({ type: "br" });
      } else {
        buf += "\n";
      }
      i++;
      continue;
    }

    buf += ch;
    i++;
  }
  flush();
  return out;
}

function findClosing(src: string, open: number, o: string, c: string): number {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === "\\") {
      i++;
      continue;
    }
    if (src[i] === o) depth++;
    else if (src[i] === c) {
      depth--;
      if (depth === 0) return i;
    } else if (src[i] === "\n" && src[i + 1] === "\n") return -1;
  }
  return -1;
}

function findEmphasisEnd(src: string, from: number, marker: string): number {
  let i = from;
  while (i < src.length) {
    if (src[i] === "\\") {
      i += 2;
      continue;
    }
    if (src[i] === "`") {
      const end = src.indexOf("`", i + 1);
      if (end === -1) return -1;
      i = end + 1;
      continue;
    }
    if (src.startsWith(marker, i) && !/\s/.test(src[i - 1] ?? " ")) {
      // `**` must not be read as the end of a single `*` emphasis.
      if (marker.length === 1 && src[i + 1] === marker) {
        i += 2;
        continue;
      }
      if (marker === "_" && /\w/.test(src[i + 1] ?? "")) {
        i++;
        continue;
      }
      return i;
    }
    if (src[i] === "\n" && src[i + 1] === "\n") return -1;
    i++;
  }
  return -1;
}
