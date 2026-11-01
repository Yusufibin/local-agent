<script lang="ts">
  import type { SessionState, ToolCard } from "../store/session";
  import { liveAssistantText, visibleMessages } from "../store/session";
  import Message from "./Message.svelte";

  let { session, onworkspace, onconfigure }: {
    session: SessionState;
    onworkspace: () => unknown;
    onconfigure: () => unknown;
  } = $props();
  let extra = $state(0);

  function cardsFor(): ToolCard[] {
    return Object.values(session.toolCards);
  }

  let windowed = $derived(visibleMessages(session.messages, extra));
</script>

<div class="transcript" data-testid="transcript">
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
  {#each windowed.slice as message, i}
    <Message
      {message}
      extraText={i === windowed.slice.length - 1 && session.runState === "running"
        ? liveAssistantText(session)
        : ""}
      cards={i === windowed.slice.length - 1 ? cardsFor() : []}
    />
  {/each}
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