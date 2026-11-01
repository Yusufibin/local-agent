import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const script = path.join(repo, "scripts/check-package-secrets.mjs");

describe("package credential guard", () => {
  it("accepts public settings but rejects credential seeds without printing contents", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "local-agent-package-"));
    try {
      const seed = path.join(root, "agent-runtime/vendor/seed");
      fs.mkdirSync(seed, { recursive: true });
      fs.writeFileSync(path.join(seed, "settings.json"), "{}");
      expect(spawnSync(process.execPath, [script, root]).status).toBe(0);
      fs.writeFileSync(path.join(seed, "auth.json"), '{"key":"test-credential-never-print"}');
      const rejected = spawnSync(process.execPath, [script, root], { encoding: "utf8" });
      expect(rejected.status).toBe(1);
      expect(rejected.stderr).toContain("auth.json");
      expect(rejected.stderr).not.toContain("test-credential-never-print");
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
  });

  it("build scripts and release workflow do not seed developer credentials", () => {
    const vendor = fs.readFileSync(path.join(repo, "scripts/vendor-runtime.sh"), "utf8");
    const release = fs.readFileSync(path.join(repo, ".github/workflows/release-windows.yml"), "utf8");
    expect(vendor).not.toContain(".pi/agent/auth.json");
    expect(vendor).not.toContain("OPENCODE_AUTH_JSON");
    expect(release).not.toContain("secrets.OPENCODE");
    expect(release).toContain("check-package-secrets.mjs");
  });
});
