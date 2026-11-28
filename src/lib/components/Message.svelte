<script lang="ts">
  import type { TranscriptMessage, ToolCard } from "../store/session";
  import ToolCardView from "./ToolCard.svelte";
  import Markdown from "./Markdown.svelte";
  import { copyText } from "../clipboard";

  let {
    message,
    liveText = "",
    liveThinking = "",
    streaming = false,
    cards = [],
  }: {
    message: TranscriptMessage;
    liveText?: string;
    liveThinking?: string;
    streaming?: boolean;
    cards?: ToolCard[];
  } = $props();

  let cardById = $derived(new Map(cards.map((c) => [c.toolCallId, c])));
  let inlineIds = $derived(
    new Set(message.content.flatMap((b) => (b.type === "toolCall" ? [b.id] : []))),
  );
  let trailing = $derived(cards.filter((c) => !inlineIds.has(c.toolCallId)));
  let plainText = $derived(
    [...message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])), liveText]
      .filter(Boolean)
      .join("\n\n"),
  );
  let copied = $state(false);

  async function copyMessage() {
    if (await copyText(plainText)) {
      copied = true;
      setTimeout(() => (copied = false), 1200);
    }
  }
</script>

<article class="msg {message.role}" class:streaming data-testid="message">
  <div class="role">
    <span>{message.role}</span>
    {#if plainText && !streaming}
      <button type="button" class="ghost msg-copy" onclick={copyMessage} aria-label="Copy message">{copied ? "Copied" : "Copy"}</button>
    {/if}
  </div>
  <div class="bubble">
    {#each message.content as block}
      {#if block.type === "thinking"}
        {#if block.thinking.trim()}
          <details><summary>Thinking</summary><pre>{block.thinking}</pre></details>
        {/if}
      {:else if block.type === "text"}
        {#if message.role === "user"}
          <div class="user-text">{block.text}</div>
        {:else}
          <Markdown text={block.text} />
        {/if}
      {:else if block.type === "toolCall"}
        {@const card = cardById.get(block.id)}
        {#if card}<ToolCardView {card} />{/if}
      {/if}
    {/each}
    {#if liveThinking}
      <details open><summary>Thinking…</summary><pre>{liveThinking}</pre></details>
    {/if}
    {#if liveText}<Markdown text={liveText} />{/if}
    {#if streaming && !liveText && !liveThinking && message.content.length === 0}
      <div class="typing" aria-label="Agent is working"><span></span><span></span><span></span></div>
    {/if}
    {#each trailing as card (card.toolCallId)}
      <ToolCardView {card} />
    {/each}
  </div>
</article>
