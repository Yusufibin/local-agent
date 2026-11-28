<script lang="ts">
  import { tick } from "svelte";
  import type { SessionState } from "../store/session";
  import {
    cardsByMessage,
    isToolResultMessage,
    liveAssistantText,
    liveThinkingText,
    visibleMessages,
  } from "../store/session";
  import Message from "./Message.svelte";

  let { session, onworkspace, onconfigure }: {
    session: SessionState;
    onworkspace: () => unknown;
    onconfigure: () => unknown;
  } = $props();
  let extra = $state(0);
  let scroller: HTMLDivElement | undefined = $state();
  let pinned = $state(true);

  let conversation = $derived(session.messages.filter((m) => !isToolResultMessage(m)));
  let windowed = $derived(visibleMessages(conversation, extra));
  let cardMap = $derived(cardsByMessage(session, windowed.slice));
  let running = $derived(session.runState === "running");
  // Streaming deltas belong to the message being produced, or the newest one as a fallback.
  let liveId = $derived(session.currentMessageId ?? windowed.slice[windowed.slice.length - 1]?.id ?? null);
  let liveText = $derived(running ? liveAssistantText(session) : "");
  let liveThinking = $derived(running ? liveThinkingText(session) : "");

  function onscroll() {
    if (!scroller) return;
    pinned = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 80;
  }

  async function scrollToBottom(smooth = false) {
    await tick();
    scroller?.scrollTo({ top: scroller.scrollHeight, behavior: smooth ? "smooth" : "auto" });
    pinned = true;
  }

  // Follow new output while the reader is at the bottom; never yank them back up-thread.
  $effect(() => {
    void session.messages.length;
    void liveText.length;
    void liveThinking.length;
    void Object.keys(session.toolCards).length;
    if (pinned) scrollToBottom();
  });
</script>

<div class="transcript" data-testid="transcript" bind:this={scroller} {onscroll}>
  {#each session.banners as b}
    <div class="banner">
      {#if b === "compaction"}Compacting context…
      {:else if b === "retry"}Retrying…
      {:else if b === "restarting"}Restarting sidecar…
      {:else}{b}{/if}
    </div>
  {/each}
  {#if session.missingPi}
    <div class="banner">Installe Pi : {session.missingPi}</div>
  {/if}
  {#each Object.values(session.widgets) as lines}
    <pre class="muted">{lines.join("\n")}</pre>
  {/each}
  {#if windowed.hidden > 0}
    <button
      type="button"
      class="muted"
      data-testid="load-earlier"
      onclick={() => (extra += 50)}
    >
      Load earlier ({windowed.hidden} hidden)
    </button>
  {/if}
  {#each windowed.slice as message (message.id)}
    <Message
      {message}
      streaming={running && message.id === liveId && message.role === "assistant"}
      liveText={message.id === liveId ? liveText : ""}
      liveThinking={message.id === liveId ? liveThinking : ""}
      cards={cardMap.get(message.id) ?? []}
    />
  {/each}
  {#if !pinned && session.messages.length > 0}
    <button type="button" class="jump-latest" data-testid="jump-latest" onclick={() => scrollToBottom(true)}>
      ↓ Latest
    </button>
  {/if}
  {#if session.messages.length === 0}
    <div class="empty-hero">
      <div class="hero-eyebrow">YOUR PROJECT. YOUR WORKSPACE.</div>
      <h1>Start with a folder.</h1>
      <p class="hero-description">Explore a codebase, plan a change, or build something new.<br />You choose the project and review the agent’s actions.</p>
      <div class="onboarding-actions">
        <button type="button" class="primary" onclick={onworkspace}>Choose a project</button>
        <button type="button" onclick={onconfigure}>Configure provider</button>
      </div>
      <div class="setup-steps" aria-label="Getting started">
        <span class:ready={!!session.activeRoot}>01 · {session.activeRoot ? "Project selected" : "Choose your project"}</span>
        <span>02 · Add your provider key</span>
        <span class:ready={!!session.modelId}>03 · {session.modelId ? "Model selected" : "Choose a model"}</span>
      </div>
      <p class="hero-privacy">Files are accessed locally. Model requests are sent to your chosen provider.</p>
    </div>
  {/if}
</div>