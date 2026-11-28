import { describe, expect, it } from "vitest";
import { parseInline, parseMarkdown, safeHref } from "../src/lib/markdown";
import { diffLines, diffStats } from "../src/lib/diff";

describe("markdown parser", () => {
  it("parses headings, paragraphs and rules", () => {
    const b = parseMarkdown("# Title\n\nSome text\nwrapped.\n\n---\n## Next");
    expect(b.map((x) => x.type)).toEqual(["heading", "paragraph", "hr", "heading"]);
    expect(b[0]).toMatchObject({ level: 1, children: [{ type: "text", text: "Title" }] });
  });

  it("keeps fenced code verbatim, including markdown-looking content", () => {
    const b = parseMarkdown("```ts\nconst a = **b**;\n# not a heading\n```\nafter");
    expect(b[0]).toEqual({ type: "code", lang: "ts", text: "const a = **b**;\n# not a heading" });
    expect(b[1].type).toBe("paragraph");
  });

  it("renders an unterminated fence while streaming", () => {
    const b = parseMarkdown("```py\nprint(1)");
    expect(b).toEqual([{ type: "code", lang: "py", text: "print(1)" }]);
  });

  it("parses nested and ordered lists with task items", () => {
    const b = parseMarkdown("1. one\n2. two\n   - nested\n3. three\n\n- [x] done\n- [ ] todo");
    expect(b[0]).toMatchObject({ type: "list", ordered: true, start: 1 });
    const ol = b[0] as Extract<(typeof b)[number], { type: "list" }>;
    expect(ol.items).toHaveLength(3);
    expect(ol.items[1].children.map((c) => c.type)).toEqual(["paragraph", "list"]);
    const ul = b[1] as Extract<(typeof b)[number], { type: "list" }>;
    expect(ul.items.map((i) => i.checked)).toEqual([true, false]);
  });

  it("parses tables with alignment", () => {
    const b = parseMarkdown("| a | b |\n|:--|--:|\n| 1 | `x|y` |");
    expect(b[0]).toMatchObject({ type: "table", align: ["left", "right"] });
    const t = b[0] as Extract<(typeof b)[number], { type: "table" }>;
    expect(t.rows[0][1]).toEqual([{ type: "code", text: "x|y" }]);
  });

  it("parses blockquotes", () => {
    const b = parseMarkdown("> quoted **bold**\n> more");
    expect(b[0].type).toBe("blockquote");
  });

  it("parses inline styles", () => {
    expect(parseInline("a **b** *c* _d_ ~~e~~ `f`")).toEqual([
      { type: "text", text: "a " },
      { type: "strong", children: [{ type: "text", text: "b" }] },
      { type: "text", text: " " },
      { type: "em", children: [{ type: "text", text: "c" }] },
      { type: "text", text: " " },
      { type: "em", children: [{ type: "text", text: "d" }] },
      { type: "text", text: " " },
      { type: "del", children: [{ type: "text", text: "e" }] },
      { type: "text", text: " " },
      { type: "code", text: "f" },
    ]);
  });

  it("does not treat snake_case or lone markers as emphasis", () => {
    expect(parseInline("my_var_name and 2 * 3")).toEqual([{ type: "text", text: "my_var_name and 2 * 3" }]);
  });

  it("only links safe schemes", () => {
    expect(parseInline("[ok](https://example.com)")).toEqual([
      { type: "link", href: "https://example.com", children: [{ type: "text", text: "ok" }] },
    ]);
    expect(parseInline("[bad](javascript:alert(1))")).toEqual([{ type: "text", text: "bad" }]);
    expect(safeHref("data:text/html,x")).toBeNull();
    expect(safeHref("file:///etc/passwd")).toBeNull();
  });

  it("autolinks bare URLs without trailing punctuation", () => {
    const out = parseInline("see https://example.com/a.");
    expect(out[1]).toMatchObject({ type: "link", href: "https://example.com/a" });
    expect(out[2]).toEqual({ type: "text", text: "." });
  });

  it("keeps raw HTML as text", () => {
    expect(parseInline("<img src=x onerror=alert(1)>")).toEqual([
      { type: "text", text: "<img src=x onerror=alert(1)>" },
    ]);
  });
});

describe("diff helpers", () => {
  it("classifies lines and counts changes", () => {
    const d = "--- a/x\n+++ b/x\n@@ -1,2 +1,2 @@\n ctx\n-old\n+new\n+more\n";
    expect(diffLines(d).map((l) => l.kind)).toEqual(["meta", "meta", "hunk", "ctx", "del", "add", "add"]);
    expect(diffStats(d)).toEqual({ added: 2, removed: 1 });
  });
});
