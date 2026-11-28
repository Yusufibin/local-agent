<script lang="ts">
  import type { Inline } from "../markdown";
  import { copyText } from "../clipboard";
  import Self from "./Inline.svelte";

  let { nodes }: { nodes: Inline[] } = $props();

  async function copyLink(e: MouseEvent, href: string) {
    // The webview must never navigate away from the app; links are copied instead.
    e.preventDefault();
    const el = e.currentTarget as HTMLElement;
    if (await copyText(href)) {
      el.dataset.copied = "true";
      setTimeout(() => delete el.dataset.copied, 1200);
    }
  }
</script>

{#each nodes as node}{#if node.type === "text"}{node.text}{:else if node.type === "code"}<code>{node.text}</code>{:else if node.type === "strong"}<strong><Self nodes={node.children} /></strong>{:else if node.type === "em"}<em><Self nodes={node.children} /></em>{:else if node.type === "del"}<del><Self nodes={node.children} /></del>{:else if node.type === "link"}<a href={node.href} title="Copy link: {node.href}" rel="noreferrer noopener" onclick={(e) => copyLink(e, node.href)}><Self nodes={node.children} /></a>{:else if node.type === "br"}<br />{/if}{/each}
