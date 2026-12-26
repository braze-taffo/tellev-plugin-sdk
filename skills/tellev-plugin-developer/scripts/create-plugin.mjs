#!/usr/bin/env node
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { validatePluginDir } from "./validate-plugin.mjs";

const help = "node create-plugin.mjs <id> <name> [--template basic|service|app] [--out directory] [--author name]";
const templates = fileURLToPath(new URL("../templates/", import.meta.url));

function create() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      template: { type: "string", default: "basic" },
      out: { type: "string" }, author: { type: "string" }, help: { type: "boolean" },
    },
  });
  if (values.help) return console.log(help);
  if (positionals.length !== 2) throw new Error(help);
  const [id, rawName] = positionals;
  const name = rawName.trim();
  const kind = values.template;
  if (!["basic", "service", "app"].includes(kind)) throw new Error(help);
  if (!/^[a-z0-9][a-z0-9._-]{1,63}$/.test(id) || id.startsWith("tellev.") ||
      (kind !== "basic" && /^host(\.|$)/.test(id))) {
    throw new Error("请用个人命名空间，例如 myname.notes。不要使用宿主保留前缀。");
  }
  if (!name || name.length > 64 || /[\x00-\x1f]/.test(name)) throw new Error("名称需要 1 至 64 个字符");
  if (values.author && (values.author.length > 80 || /[\x00-\x1f]/.test(values.author))) {
    throw new Error("作者名需在 80 个字符以内");
  }
  const template = join(templates, kind + "-plugin");
  const out = resolve(values.out ?? join("plugins", id));
  const files = new Map();
  for (const rel of readdirSync(template, { recursive: true, withFileTypes: true })) {
    if (!rel.isFile()) continue;
    const src = join(rel.parentPath, rel.name);
    const subpath = src.slice(template.length + 1);
    // Keep manifest, QuickJS and WebView service names in sync across projects.
    const code = readFileSync(src, "utf8").replace(/\b(?:myapp|affection)\./g, id + ".");
    files.set(subpath, code);
  }
  const manifest = JSON.parse(files.get("manifest.json"));
  Object.assign(manifest, { id, name, minHostVersion: "2.0.0" });
  if (values.author?.trim()) manifest.author = values.author.trim();
  else delete manifest.author;
  if (manifest.uiContributions?.[0]) manifest.uiContributions[0].label = name;
  files.set("manifest.json", JSON.stringify(manifest, null, 2) + "\n");
  mkdirSync(dirname(out), { recursive: true });
  // Exclusive creation protects an existing project, even if the name is reused.
  try { mkdirSync(out); }
  catch (e) {
    if (e.code === "EEXIST") throw new Error("目标已存在，未覆盖文件。请使用 --out 另选目录。");
    throw e;
  }
  for (const [rel, text] of files) {
    const target = join(out, rel);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text, { flag: "wx" });
  }
  const result = validatePluginDir(out);
  if (!result.valid) throw new Error(JSON.stringify(result.diagnostics));
  console.log("Created " + id + " (" + kind + ") in " + out);
}
try { create(); } catch (e) { console.error(e.message); process.exitCode = 1; }
