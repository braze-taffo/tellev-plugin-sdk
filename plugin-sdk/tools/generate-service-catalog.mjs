#!/usr/bin/env node
// Snapshot only public string constants. Normal checks need no Android checkout.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values: args } = parseArgs({ options: { from: { type: "string" }, check: { type: "boolean" } } });
const root = fileURLToPath(new URL("../../", import.meta.url));
const snapshot = "plugin-sdk/contracts/PluginModels.kt";
const source = readFileSync(args.from || resolve(root, snapshot), "utf8");
const catalog = { generatedFrom: snapshot };
const lines = [
  "// Public constants extracted from Tellev PluginModels.kt (AGPL-3.0).",
  "// Only an offline input for the SDK. No Android dependencies.",
  "object PluginPlatformConstants {",
];
for (const [key, block] of Object.entries({
  services: "Services", events: "Events", slots: "Slots", pipelineStages: "PipelineStages",
})) {
  const section = source.match(new RegExp("object\\s+" + block + "\\s*\\{([\\s\\S]*?)\\n\\s*\\}"));
  if (!section) throw new Error("Missing public contract: " + block);
  const entries = Array.from(section[1].matchAll(/const\s+val\s+(\w+)\s*=\s*"([^"]+)"/g),
    m => ({ key: m[1], value: m[2] }));
  if (!entries.length || new Set(entries.map(e => e.value)).size !== entries.length) {
    throw new Error("Empty or duplicate public API in " + block);
  }
  catalog[key] = entries;
  lines.push("    object " + block + " {");
  for (const e of entries) lines.push('        const val ' + e.key + ' = "' + e.value + '"');
  lines.push("    }");
}
lines.push("}", "");
for (const [name, data] of [
  [snapshot, lines.join("\n")],
  ["plugin-sdk/service-catalog.generated.json", JSON.stringify(catalog, null, 2) + "\n"],
]) {
  const output = resolve(root, name);
  if (args.check) {
    if (readFileSync(output, "utf8").replaceAll("\r\n", "\n") !== data) {
      throw new Error(name + " is out of date");
    }
  } else {
    mkdirSync(dirname(output), { recursive: true });
    writeFileSync(output, data, "utf8");
  }
}
console.log("Catalog OK: " + [catalog.services, catalog.events, catalog.slots, catalog.pipelineStages]
  .map(items => items.length).join("/") + " services/events/slots/stages");
