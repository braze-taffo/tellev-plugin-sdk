#!/usr/bin/env node
// A copied Skill folder must stay usable without npm, Git or the repository.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values: { check } } = parseArgs({ options: { check: { type: "boolean" } } });
const root = fileURLToPath(new URL("../../", import.meta.url));
const folder = resolve(root, "skills/tellev-plugin-developer");
const copies = {
  "LICENSE": "LICENSE",
  "docs/plugin-architecture/COMPAT-SCRIPTS.md": "references/compat-scripts.md",
  "docs/plugin-architecture/COMPAT-TEMPLATES.md": "references/compat-templates.md",
  "plugin-sdk/tools/validate-plugin.mjs": "scripts/validate-plugin.mjs",
  "plugin-sdk/tools/package-plugin.mjs": "scripts/package-plugin.mjs",
  "plugin-sdk/schemas/manifest.schema.json": "references/manifest.schema.json",
  "plugin-sdk/tellev-plugin-sdk.d.ts": "references/tellev-plugin-sdk.d.ts",
  "plugin-sdk/service-catalog.generated.json": "references/service-catalog.generated.json",
  "docs/plugin-architecture/HOST-API.md": "references/host-api.md",
};
for (const [source, target] of Object.entries(copies)) {
  const input = readFileSync(resolve(root, source));
  const output = resolve(folder, target);
  if (check) {
    if (!readFileSync(output).equals(input)) throw new Error(target + " differs from " + source);
  } else {
    writeFileSync(output, input);
  }
}
console.log(check ? "Skill resources match the SDK." : "Skill resources updated.");
