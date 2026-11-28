<script lang="ts">
  import { diffLines } from "../diff";
  let { text }: { text: string } = $props();
  let lines = $derived(diffLines(text));
</script>

<pre class="diff" data-testid="diff">{#each lines as line}<span class="diff-line {line.kind}">{line.text}{"\n"}</span>{/each}</pre>
