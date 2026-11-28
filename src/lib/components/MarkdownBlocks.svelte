<script lang="ts">
  import type { Block } from "../markdown";
  import Inline from "./Inline.svelte";
  import CodeBlock from "./CodeBlock.svelte";
  import Self from "./MarkdownBlocks.svelte";

  let { blocks }: { blocks: Block[] } = $props();
</script>

{#each blocks as block}
  {#if block.type === "heading"}
    <svelte:element this={`h${Math.min(block.level + 2, 6)}`} class="md-h md-h{block.level}"><Inline nodes={block.children} /></svelte:element>
  {:else if block.type === "paragraph"}
    <p><Inline nodes={block.children} /></p>
  {:else if block.type === "code"}
    <CodeBlock lang={block.lang} text={block.text} />
  {:else if block.type === "list"}
    {#if block.ordered}
      <ol start={block.start}>
        {#each block.items as item}<li><Self blocks={item.children} /></li>{/each}
      </ol>
    {:else}
      <ul>
        {#each block.items as item}
          <li class:task={item.checked !== null}>
            {#if item.checked !== null}<input type="checkbox" checked={item.checked} disabled aria-label={item.checked ? "done" : "todo"} />{/if}
            <Self blocks={item.children} />
          </li>
        {/each}
      </ul>
    {/if}
  {:else if block.type === "blockquote"}
    <blockquote><Self blocks={block.children} /></blockquote>
  {:else if block.type === "table"}
    <div class="md-table">
      <table>
        <thead><tr>{#each block.head as cell, c}<th style:text-align={block.align[c]}><Inline nodes={cell} /></th>{/each}</tr></thead>
        <tbody>
          {#each block.rows as row}
            <tr>{#each row as cell, c}<td style:text-align={block.align[c]}><Inline nodes={cell} /></td>{/each}</tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else if block.type === "hr"}
    <hr />
  {/if}
{/each}
