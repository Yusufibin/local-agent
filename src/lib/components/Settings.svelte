<script lang="ts">
  let {
    permissionMode, onmode, onsecret, onworkspace, onroot, expert = false,
  }: {
    permissionMode: string;
    onmode: (mode: string) => unknown;
    onsecret: (provider: string, key: string) => unknown | Promise<unknown>;
    onworkspace: () => unknown;
    onroot: () => unknown;
    expert?: boolean;
  } = $props();
  let provider = $state("anthropic");
  let key = $state("");
  let saving = $state(false);
  let saved = $state(false);
  let error = $state("");

  async function saveKey() {
    if (!provider.trim() || !key.trim() || saving) return;
    saving = true;
    saved = false;
    error = "";
    const submittedKey = key;
    try {
      await onsecret(provider.trim(), submittedKey);
      key = "";
      saved = true;
    } catch (reason) {
      error = String(reason).replaceAll(submittedKey, "[redacted]");
    } finally {
      saving = false;
    }
  }
</script>

<div class="panel">
  <strong>Settings</strong>
  <div style="margin-top:0.5rem">
    <label class="muted" for="perm">Access to your project</label>
    <select id="perm" value={permissionMode} onchange={(e) => onmode((e.currentTarget as HTMLSelectElement).value)}>
      <option value="readonly">Read only</option>
      <option value="ask">Ask before changes</option>
      <option value="full">Full access</option>
    </select>
    <p class="muted settings-hint">{permissionMode === "readonly" ? "Explore files without writing or running shell commands." : permissionMode === "full" ? "Allow project changes and commands without routine approval." : "Review file changes and commands before they run."}</p>
  </div>
  <div class="row" style="margin-top:0.5rem">
    <button type="button" onclick={onworkspace}>Choose project…</button>
    <button type="button" onclick={onroot}>Add folder…</button>
  </div>
  <form class="secret-box" onsubmit={(event) => { event.preventDefault(); saveKey(); }}>
    <label class="muted" for="prov">Provider</label>
    <input id="prov" bind:value={provider} placeholder="anthropic, openai, openrouter…" disabled={saving} required />
    <label class="muted" for="api-key">API key</label>
    <input id="api-key" type="password" bind:value={key} autocomplete="off" disabled={saving} required oninput={() => { saved = false; error = ""; }} placeholder="Paste your provider key" />
    <p class="muted settings-hint">Saved on this computer. Local storage is not encrypted.</p>
    <button type="submit" disabled={saving || !provider.trim() || !key.trim()}>{saving ? "Saving…" : "Save key"}</button>
    {#if saved}<p class="settings-feedback" role="status">Key saved. Choose an available model above.</p>{/if}
    {#if error}<p class="settings-error" role="alert">Could not save the key: {error}</p>{/if}
  </form>
  {#if expert}<p class="muted">Expert approval settings are managed in settings.json.</p>{/if}
</div>
