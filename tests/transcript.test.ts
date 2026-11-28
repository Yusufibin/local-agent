/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from "vitest";
import { flushSync, mount, unmount } from "svelte";
import Chat from "../src/lib/components/Chat.svelte";
import { cardsByMessage, initialState, reduce, type SessionState } from "../src/lib/store/session";

const history = [
  { role: "user", content: [{ type: "text", text: "List files" }] },
  {
    role: "assistant",
    content: [
      { type: "text", text: "Looking with **ls**:" },
      { type: "toolCall", id: "c1", name: "ls", arguments: { path: "." } },
    ],
  },
  { role: "toolResult", toolCallId: "c1", toolName: "ls", content: [{ type: "text", text: "a.txt\n" }], isError: false },
  {
    role: "assistant",
    content: [
      { type: "toolCall", id: "c2", name: "edit", arguments: { path: "a.txt" } },
    ],
  },
  {
    role: "toolResult",
    toolCallId: "c2",
    toolName: "edit",
    content: [{ type: "text", text: "ok" }],
    details: { diff: "-old\n+new" },
    isError: false,
  },
  { role: "assistant", content: [{ type: "text", text: "Done. <script>alert(1)</script>" }] },
];

function hydrated(): SessionState {
  return reduce(initialState(), { type: "hydrate", messages: history });
}

describe("tool cards from history", () => {
  it("rebuilds cards with args and results on hydrate", () => {
    const s = hydrated();
    expect(s.toolCards.c1).toMatchObject({ toolName: "ls", args: { path: "." }, body: "a.txt\n", status: "done" });
    expect(s.toolCards.c2.diff).toBe("-old\n+new");
  });

  it("anchors each card to the message that issued it", () => {
    const s = hydrated();
    const map = cardsByMessage(s, s.messages);
    expect(map.get("h-1")?.map((c) => c.toolCallId)).toEqual(["c1"]);
    expect(map.get("h-3")?.map((c) => c.toolCallId)).toEqual(["c2"]);
    expect(map.get("h-5")).toBeUndefined();
  });

  it("attaches unreferenced live cards to the newest message", () => {
    let s = hydrated();
    s = reduce(s, {
      type: "host",
      event: { kind: "rpc", event: { type: "tool_execution_start", toolCallId: "live", toolName: "bash", args: {} } },
    });
    const map = cardsByMessage(s, s.messages.slice(-1));
    expect(map.get("h-5")?.map((c) => c.toolCallId)).toEqual(["live"]);
  });

  it("drops stale cards when another session is hydrated", () => {
    let s = hydrated();
    s = reduce(s, { type: "hydrate", messages: [] });
    expect(s.toolCards).toEqual({});
  });
});

describe("Chat rendering", () => {
  let app: ReturnType<typeof mount> | undefined;
  afterEach(() => {
    if (app) unmount(app);
    app = undefined;
    document.body.innerHTML = "";
  });

  it("renders markdown, inline tool cards and hides raw tool results", () => {
    const target = document.createElement("div");
    document.body.appendChild(target);
    app = mount(Chat, { target, props: { session: hydrated(), onworkspace: () => {}, onconfigure: () => {} } });
    flushSync();
    const messages = target.querySelectorAll('[data-testid="message"]');
    expect(messages).toHaveLength(4);
    expect(target.querySelector(".md strong")?.textContent).toBe("ls");
    const cards = target.querySelectorAll('[data-testid="tool-card"]');
    expect(cards).toHaveLength(2);
    expect(messages[1].contains(cards[0])).toBe(true);
    expect(target.querySelector(".diff-line.add")?.textContent?.trim()).toBe("+new");
    // Model output is text, never markup.
    expect(target.querySelector("script")).toBeNull();
    expect(target.textContent).toContain("<script>alert(1)</script>");
  });
});
