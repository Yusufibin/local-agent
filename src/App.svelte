<script lang="ts">
  import { onDestroy, onMount, tick } from "svelte";
  import { isTauri } from "@tauri-apps/api/core";
  import Chat from "./lib/components/Chat.svelte";
  import Composer from "./lib/components/Composer.svelte";
  import ApprovalModal from "./lib/components/ApprovalModal.svelte";
  import SessionList from "./lib/components/SessionList.svelte";
  import ModelPicker from "./lib/components/ModelPicker.svelte";
  import StatusBar from "./lib/components/StatusBar.svelte";
  import Settings from "./lib/components/Settings.svelte";
  import { api } from "./lib/api";
  import { listenHostEvents } from "./lib/events";
  import {
    initialState,
    planComposerSubmit,
    reduce,
    SILENCE_MS,
    type SessionState,
  } from "./lib/store/session";
  import type { HostEvent } from "./lib/protocol/events";

  let sessionState: SessionState = $state(initialState());
  let sessions: { path: string; id?: string; name?: string; timestamp?: string }[] = $state([]);
  let models: { id?: string; provider?: string; name?: string }[] = $state([]);
  let chromeOpen = $state(false);
  let unlisten: (() => void) | undefined;
  let statsTimer: ReturnType<typeof setInterval> | undefined;
  let watchdogTimer: ReturnType<typeof setInterval> | undefined;
  let lastEventAt = Date.now();
  let uiError = $state("");
  let preview = $state(false);

  async function chooseWorkspace() {
    uiError = "";
    try {
      const result = await api.pickWorkspace() as { activeRoot?: string };
      if (result?.activeRoot) {
        sessionState = reduce(sessionState, { type: "set_workspace", activeRoot: result.activeRoot });
        await refreshModels();
        await refreshSessions();
      }
    } catch (error) {
      uiError = preview ? "Open the desktop app to choose a local project." : String(error);
    }
  }

  async function configureProvider() {
    chromeOpen = true;
    await tick();
    document.getElementById("prov")?.focus();
  }

  async function action(operation: () => Promise<unknown>) {
    uiError = "";
    try { await operation(); } catch (error) { uiError = String(error); }
  }

  function toggleChrome() {
    chromeOpen = !chromeOpen;
  }

  function apply(event: HostEvent) {
    lastEventAt = Date.now();
    sessionState = reduce(sessionState, { type: "host", event });
  }

  async function refreshSessions() {
    try {
      sessions = (await api.listSessions()) as typeof sessions;
    } catch {
      sessions = [];
    }
  }

  async function refreshModels() {
    try {
      const r = await api.getAvailableModels();
      models = (r.models as typeof models) ?? [];
    } catch {
      models = [];
    }
  }

  async function refreshStats() {
    try {
      const stats = await api.getSessionStats();
      sessionState = reduce(sessionState, { type: "set_stats", stats });
    } catch {
      /* sidecar idle */
    }
  }

  async function bootstrap() {
    if (!isTauri()) { preview = true; return; }
    try {
      const settings = await api.getSettings();
      sessionState = reduce(sessionState, {
        type: "set_workspace",
        activeRoot: (settings.activeRoot as string) ?? null,
        permissionMode: (settings.permissionMode as string) ?? "ask",
      });
    } catch {
      /* browser / no tauri */
    }
    try {
      const st = await api.getState();
      if (st?.missingPi) {
        apply({ kind: "log", level: "error", message: String(st.install ?? st.missingPi) });
      } else if (st?.crashed) {
        apply({
          kind: "process",
          status: "crashed",
          message: String(st.stderr ?? ""),
        });
      } else {
        const model = st?.model as { id?: string } | undefined;
        sessionState = reduce(sessionState, {
          type: "set_model",
          modelId: model?.id ?? null,
          thinkingLevel: (st?.thinkingLevel as string) ?? null,
        });
      }
    } catch {
      /* ignore */
    }
    try {
      await api.agentStart();
      const st = await api.getState();
      const model = st?.model as { id?: string } | undefined;
      if (model?.id) {
        sessionState = reduce(sessionState, { type: "set_model", modelId: model.id });
      }
      const msgs = await api.getMessages();
      if (msgs?.messages) sessionState = reduce(sessionState, { type: "hydrate", messages: msgs.messages });
    } catch (e) {
      const msg = String(e);
      apply({ kind: "process", status: "crashed", message: msg });
    }
    await refreshSessions();
    await refreshModels();
    await refreshStats();
  }

  onMount(() => {
    listenHostEvents((ev) => {
      apply(ev);
      if (ev.kind === "rpc" && ev.event.type === "agent_settled") {
        refreshStats();
        if (statsTimer) {
          clearInterval(statsTimer);
          statsTimer = undefined;
        }
      }
      if (ev.kind === "rpc" && ev.event.type === "agent_start") {
        if (!statsTimer) statsTimer = setInterval(refreshStats, 2000);
      }
    }).then((u) => {
      unlisten = u;
    });
    watchdogTimer = setInterval(() => {
      if (sessionState.runState !== "running" || sessionState.silenceBanner) return;
      const dt = Date.now() - lastEventAt;
      if (dt >= SILENCE_MS) {
        sessionState = reduce(sessionState, { type: "silence", silenceMs: dt });
      }
    }, 5000);
    bootstrap();
  });

  onDestroy(() => {
    unlisten?.();
    if (statsTimer) clearInterval(statsTimer);
    if (watchdogTimer) clearInterval(watchdogTimer);
  });

  async function restartSidecar() {
    sessionState = reduce(sessionState, { type: "restarting" });
    try {
      await api.agentRestart();
      sessionState = reduce(sessionState, { type: "restarted" });
      const st = await api.getState();
      const model = st?.model as { id?: string } | undefined;
      if (model?.id) {
        sessionState = reduce(sessionState, { type: "set_model", modelId: model.id });
      }
      await hydrateFromSession();
      await refreshModels();
      await refreshStats();
    } catch (e) {
      apply({ kind: "process", status: "crashed", message: String(e) });
    }
  }

  async function submit(kind: "enter" | "alt-enter") {
    const intent = planComposerSubmit(sessionState, sessionState.composer, { kind });
    if (intent.op === "none") return;
    const text = "text" in intent ? intent.text : "";
    sessionState = reduce(sessionState, { type: "set_composer", text: "" });
    try {
      if (intent.op === "prompt") await api.prompt(text);
      if (intent.op === "steer") await api.steer(text);
      if (intent.op === "follow_up") await api.followUp(text);
    } catch (e) {
      sessionState = reduce(sessionState, {
        type: "host",
        event: { kind: "log", level: "error", message: String(e) },
      });
    }
  }

  async function abort() {
    try {
      const data = await api.abort();
      sessionState = reduce(sessionState, {
        type: "abort_result",
        steering: data.steering ?? [],
        followUp: data.followUp ?? [],
      });
    } catch {
      /* ignore */
    }
  }

  async function hydrateFromSession() {
    try {
      const msgs = await api.getMessages();
      if (msgs?.messages) sessionState = reduce(sessionState, { type: "hydrate", messages: msgs.messages });
    } catch {
      /* ignore */
    }
  }
</script>

<div class="shell" class:chrome-open={chromeOpen} data-testid="shell">
  <button
    type="button"
    class="chrome-toggle"
    data-testid="chrome-toggle"
    aria-label={chromeOpen ? "Hide sidebar" : "Show sidebar"}
    aria-expanded={chromeOpen}
    aria-controls="app-sidebar"
    onclick={toggleChrome}
  >
    ☰
  </button>
  <aside
    class="sidebar"
    id="app-sidebar"
    data-testid="sidebar"
    aria-hidden={!chromeOpen}
    inert={chromeOpen ? undefined : true}
  >
    <div class="sidebar-inner">
      <SessionList
        {sessions}
        onnew={async () => {
          await api.newSession();
          await hydrateFromSession();
          await refreshSessions();
        }}
        onopen={async (path) => {
          await api.switchSession(path);
          await hydrateFromSession();
        }}
      />
      <ModelPicker
        {models}
        modelId={sessionState.modelId}
        thinking={sessionState.thinkingLevel}
        onmodel={(provider, id) => {
          api.setModel(provider, id).then(() => {
            sessionState = reduce(sessionState, { type: "set_model", modelId: id });
          });
        }}
        onthinking={(level) => {
          api.setThinkingLevel(level).then(() => {
            sessionState = reduce(sessionState, { type: "set_model", modelId: sessionState.modelId, thinkingLevel: level });
          });
        }}
      />
      <Settings
        permissionMode={sessionState.permissionMode}
        onmode={async (mode) => {
          await action(async () => {
            await api.setPermissionMode(mode);
            sessionState = reduce(sessionState, { type: "set_workspace", activeRoot: sessionState.activeRoot, permissionMode: mode });
          });
        }}
        onsecret={async (provider, key) => { await api.saveSecret(provider, key); await refreshModels(); }}
        onworkspace={chooseWorkspace}
        onroot={() => action(() => api.addRoot())}
      />
    </div>
  </aside>
  <section class="main" class:empty={sessionState.messages.length === 0}>
    <div class="main-top"></div>
    {#if sessionState.crashBanner || sessionState.silenceBanner}
      <div
        class="banner health"
        class:silence={!!sessionState.silenceBanner && !sessionState.crashBanner}
        data-testid="health-banner"
      >
        <span class="grow">{sessionState.crashBanner ?? sessionState.silenceBanner}</span>
        <button type="button" class="primary" data-testid="restart-sidecar" onclick={restartSidecar}>
          Reconnect agent
        </button>
      </div>
    {/if}
    {#if preview}<div class="preview-note" role="status">Interface preview · Open the desktop app to connect an agent.</div>{/if}
    {#if uiError}<div class="banner settings-error" role="alert">{uiError}</div>{/if}
    <Chat session={sessionState} onworkspace={chooseWorkspace} onconfigure={configureProvider} />
    {#if sessionState.queue.steering.length || sessionState.queue.followUp.length}
      <div class="chips">
        {#each sessionState.queue.steering as s}<span class="chip">steer: {s}</span>{/each}
        {#each sessionState.queue.followUp as s}<span class="chip">follow: {s}</span>{/each}
      </div>
    {/if}
    <Composer bind:value={sessionState.composer} disabled={!sessionState.activeRoot || preview} running={sessionState.runState === "running"} onsubmit={submit} onabort={abort} />
  </section>
  <StatusBar
    expanded={chromeOpen}
    modelId={sessionState.modelId}
    tokensPercent={sessionState.tokensPercent}
    sessionCost={sessionState.sessionCost}
    permissionMode={sessionState.permissionMode}
    activeRoot={sessionState.activeRoot}
    extras={sessionState.statusEntries}
  />
</div>

{#if sessionState.pendingUi[0]}
  <ApprovalModal
    request={sessionState.pendingUi[0]}
    onrespond={(payload) => {
      const id = sessionState.pendingUi[0].id;
      api.uiRespond(id, payload);
      sessionState = reduce(sessionState, { type: "dismiss_ui", id });
    }}
  />
{/if}

{#each sessionState.toasts as t}
  <div class="toast">{t.message}</div>
{/each}