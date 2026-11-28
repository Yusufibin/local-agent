<script lang="ts">
  import { parseMarkdown } from "../markdown";
  import MarkdownBlocks from "./MarkdownBlocks.svelte";

  let { text }: { text: string } = $props();
  let blocks = $derived(parseMarkdown(text));
</script>

<div class="md" data-testid="markdown"><MarkdownBlocks {blocks} /></div>
