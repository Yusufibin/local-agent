<script lang="ts">
  import type { ToolCard } from "../store/session";
  import { MAX_TOOL_BODY } from "../store/session";
  import { diffStats } from "../diff";
  import DiffView from "./DiffView.svelte";

  let { card }: { card: ToolCard } = $props();
  let open = $state(false);
  let expanded = $state(false);
  let body = $derived(
    card.body.length > MAX_TOOL_BODY ? card.body.slice(0, MAX_TOOL_BODY) + "\n…" : card.body,
  );
  let diff = $derived(card.diff || card.patch || "");
  let stats = $derived(diff ? diffStats(diff) : null);
  let summary = $derived(argSummary(card.args));

  /** One-line hint of what the tool acted on (path, command, pattern…). */
  function argSummary(args: unknown): string {
    if (!args || typeof args !== "object") return "";
    const a = args as Record<string, unknown>;
    for (const key of ["path", "file_path", "command", "pattern", "url", "query"]) {
      if (typeof a[key] === "string" && a[key]) {
        const v = (a[key] as string).replace(/\s+/g, " ").trim();
        return v.length > 90 ? v.slice(0, 89) + "…" : v;
      }
    }
    return "";
  }
</script>

<div
  class="tool-card"
  class:error={card.isError}
  class:running={card.status === "running"}
  class:expanded
  data-testid="tool-card"
>
  <div class="row">
    <span class="tool-status" aria-label={card.isError ? "error" : card.status}></span>
    <strong>{card.toolName}</strong>
    {#if summary}<code class="tool-summary grow" title={summary}>{summary}</code>{:else}<span class="grow"></span>{/if}
    {#if stats}
      <span class="diff-stat"><span class="add">+{stats.added}</span> <span class="del">−{stats.removed}</span></span>
    {/if}
    {#if card.isError}<span class="tool-error">error</span>{:else if card.status === "running"}<span class="muted">running…</span>{/if}
    <button type="button" class="ghost" onclick={() => (open = !open)} aria-expanded={open}>{open ? "Hide args" : "Args"}</button>
    {#if diff || body}
      <button type="button" class="ghost" onclick={() => (expanded = !expanded)} aria-expanded={expanded}>{expanded ? "Collapse" : "Expand"}</button>
    {/if}
  </div>
  {#if open}
    <pre>{JSON.stringify(card.args, null, 2)}</pre>
  {/if}
  {#if diff}
    <DiffView text={diff} />
  {:else if body}
    <pre>{body}</pre>
  {/if}
</div>
