/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from "vitest";
import { mount, tick, unmount } from "svelte";
import Settings from "../src/lib/components/Settings.svelte";

const mounted: ReturnType<typeof mount>[] = [];
afterEach(async () => {
  for (const component of mounted.splice(0)) await unmount(component);
  document.body.innerHTML = "";
});

async function setup(onsecret: (provider: string, key: string) => unknown | Promise<unknown>) {
  const target = document.createElement("div");
  document.body.append(target);
  mounted.push(mount(Settings, { target, props: { permissionMode: "ask", onmode: vi.fn(), onsecret, onworkspace: vi.fn(), onroot: vi.fn() } }));
  await tick();
  const input = target.querySelector<HTMLInputElement>("#api-key")!;
  input.value = "fake-test-key";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await tick();
  const submit = () => target.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  return { target, input, submit };
}

it("keeps the key until an asynchronous save has succeeded", async () => {
  let complete!: () => void;
  const save = vi.fn(() => new Promise<void>((resolve) => { complete = resolve; }));
  const { target, input, submit } = await setup(save);
  submit();
  await tick();
  expect(input.value).toBe("fake-test-key");
  expect(target.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(true);
  complete();
  await Promise.resolve();
  await tick();
  expect(input.value).toBe("");
  expect(target.querySelector('[role="status"]')?.textContent).toContain("Key saved");
  expect(save).toHaveBeenCalledWith("anthropic", "fake-test-key");
});

it("preserves failed input, reports the error and redacts a reflected key", async () => {
  const { target, input, submit } = await setup(async () => { throw new Error("Cannot save fake-test-key"); });
  submit();
  await Promise.resolve();
  await tick();
  expect(input.type).toBe("password");
  expect(input.value).toBe("fake-test-key");
  expect(target.querySelector('[role="alert"]')?.textContent).toContain("[redacted]");
  expect(target.textContent).not.toContain("fake-test-key");
  expect(target.querySelector('[role="status"]')).toBeNull();
});
