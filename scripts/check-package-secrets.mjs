#!/usr/bin/env node
/** Refuse known credential seed files before public installers are built. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = process.argv[2] ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let failed = false;
for (const relative of ["agent-runtime/vendor/seed", "packaging/seed"]) {
  const directory = path.join(root, relative);
  if (!fs.existsSync(directory)) continue;
  function inspect(folder) {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const file = path.join(folder, entry.name);
      if (entry.isSymbolicLink()) {
        console.error(`Refusing to package seed symlink: ${path.relative(root, file)}`);
        failed = true;
      } else if (entry.isDirectory()) {
        inspect(file);
      } else if (/auth|secret|credential/i.test(entry.name) && !(relative === "packaging/seed" && entry.name.endsWith(".example.json"))) {
        console.error(`Refusing to package credential seed: ${path.relative(root, file)}`);
        failed = true;
      }
    }
  }
  inspect(directory);
}
if (failed) process.exit(1);
console.log("Package credential-seed check passed.");
