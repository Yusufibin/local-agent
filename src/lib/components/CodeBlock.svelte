<script lang="ts">
  import { copyText } from "../clipboard";
  import DiffView from "./DiffView.svelte";

  let { lang = "", text }: { lang?: string; text: string } = $props();
  let copied = $state(false);

  async function copy() {
    if (await copyText(text)) {
      copied = true;
      setTimeout(() => (copied = false), 1200);
    }
  }
</script>

<div class="code-block" data-testid="code-block">
  <div class="code-head">
    <span>{lang || "text"}</span>
    <button type="button" class="ghost" onclick={copy} aria-label="Copy code">{copied ? "Copied" : "Copy"}</button>
  </div>
  {#if lang === "diff" || lang === "patch"}
    <DiffView {text} />
  {:else}
    <pre><code>{text}</code></pre>
  {/if}
</div>
