#!/usr/bin/env node
/**
 * Tellev Plugin 零依赖离线校验器（与 Kotlin PluginManifestValidator 规则保持同源对齐）
 * 用法：node plugin-sdk/tools/validate-plugin.mjs <plugin-dir> [--json]
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ID_RE = /^[a-z0-9][a-z0-9._-]{1,63}$/;
const SERVICE_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,79}$/;
const SEMVER_RE = /^\d{1,9}\.\d{1,9}\.\d{1,9}(?:-[0-9A-Za-z.-]+)?$/;
const VALID_PERMS = new Set([
  "character.read", "chat.read", "chat.write", "prompt.modify", "llm.invoke",
  "network", "files", "media", "clipboard", "microphone",
  "storage", "events", "service.call", "ui.register", "settings.read", "settings.write", "character.write", "worldbook.read", "worldbook.write", "preset.read", "preset.write", "creation.read", "creation.write", "wechat.read", "wechat.write", "settings.manage", "provider.manage", "media.manage", "persona.manage", "secrets.manage", "backup.manage", "compat.invoke", "service.replace",
]);
const VALID_SLOTS = new Set([
  "app.navigation", "app.settings", "app.overlay", "chat.header",
  "chat.message.before", "chat.message.after", "chat.message.menu", "chat.input.top",
  "chat.input.tools", "chat.background", "character.detail",
]);
const CHAT_EVENTS = new Set([
  "chat.message.saved", "chat.message.edited", "chat.message.deleted", "chat.session.changed",
  "chat.session.deleted", "generation.started", "generation.delta", "generation.ended",
]);
const PHONE_EVENTS = new Set([
  "social.wechat.changed", "social.wechat.wallet.changed", "social.wechat.relationship.changed", "social.wechat.call.changed",
]);
const MEDIA_EVENTS = new Set(["audio.tts.changed", "media.library.changed"]);
const HOST_EVENTS = new Set([...CHAT_EVENTS, ...PHONE_EVENTS, ...MEDIA_EVENTS, "character.changed", "plugin.enabled", "plugin.disabled",
  "plugin.installed", "plugin.uninstalled", "ui.notification"]);
const VALID_UI_TYPES = new Set([
  "button", "menu_item", "nav_item", "setting", "status_bar", "banner", "page_entry", "widget",
]);

function checkRelPath(rootDir, rel, pointer, diagnostics) {
  if (rel == null) return;
  if (typeof rel !== "string" || !rel.trim()) {
    diagnostics.push({ pointer, severity: "error", message: "路径不能为空白" });
    return;
  }
  if (rel.startsWith("/") || rel.includes("\\") || rel.includes(":") || rel.includes("\0")) {
    diagnostics.push({ pointer, severity: "error", message: `路径 '${rel}' 必须为相对路径` });
    return;
  }
  const segs = rel.split("/");
  if (segs.some(s => !s || s.startsWith(".") || s === "node_modules" || s.trim() !== s)) {
    diagnostics.push({ pointer, severity: "error", message: "入口须为包内可见文件，请使用 / 分隔路径" });
    return;
  }
  const full = path.resolve(rootDir, rel);
  if (!full.startsWith(path.resolve(rootDir))) {
    diagnostics.push({ pointer, severity: "error", message: `路径越界: ${rel}` });
    return;
  }
  if (!fs.existsSync(full) || !fs.statSync(full).isFile() || !segs.every((s, i) =>
    fs.readdirSync(path.join(rootDir, ...segs.slice(0, i))).includes(s))) {
    diagnostics.push({ pointer, severity: "error", message: `声明的入口文件不存在: ${rel}` });
  }
}

export function validatePluginDir(pluginDir) {
  const diagnostics = [];
  const absDir = path.resolve(pluginDir);
  if (!fs.existsSync(absDir) || !fs.statSync(absDir).isDirectory()) {
    return { valid: false, diagnostics: [{ pointer: "/", severity: "error", message: `目录不存在: ${pluginDir}` }] };
  }

  // Check the tree before opening any declared entry. A linked file is not part of the package.
  const stack = [absDir];
  let count = 0, bytes = 0;
  while (stack.length) {
    const cur = stack.pop();
    for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
      const file = path.join(cur, entry.name);
      const rel = path.relative(absDir, file).split(path.sep).join("/");
      if (entry.isSymbolicLink() || (!entry.isDirectory() && !entry.isFile())) {
        return { valid: false, diagnostics: [{ pointer: "/", severity: "error", message: "不支持链接或特殊文件 " + rel }] };
      }
      if (entry.name === "node_modules" || entry.name === ".DS_Store" || entry.name.startsWith(".git")) continue;
      if (entry.name.startsWith(".") || entry.name.trim() !== entry.name ||
          /[:\\\x00-\x1f]/.test(entry.name) || rel.length > 220 || rel.split("/").length > 16) {
        diagnostics.push({ pointer: "/", severity: "error", message: "请移除隐藏文件或调整路径 " + rel });
      }
      if (entry.isDirectory()) stack.push(file);
      else {
        const size = fs.statSync(file).size;
        bytes += size;
        if (++count > 500 || bytes > 32 * 1024 * 1024) {
          return { valid: false, diagnostics: [{ pointer: "/", severity: "error", message: "解压后最多 500 个文件、32 MiB" }] };
        }
        if (rel === "manifest.json" && size > 128 * 1024) {
          return { valid: false, diagnostics: [{ pointer: "/", severity: "error", message: "manifest.json 不能超过 128 KiB" }] };
        }
      }
    }
  }
  const manifestPath = path.join(absDir, "manifest.json");
  if (!fs.readdirSync(absDir).includes("manifest.json") || !fs.statSync(manifestPath).isFile()) {
    return { valid: false, diagnostics: [{ pointer: "/", severity: "error", message: "缺少 manifest.json" }] };
  }

  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  } catch (err) {
    return { valid: false, diagnostics: [{ pointer: "/", severity: "error", message: `manifest.json 解析失败: ${err.message}` }] };
  }

  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    return { valid: false, diagnostics: [{ pointer: "/", severity: "error", message: "清单需要一个对象" }] };
  }
  for (const [key, length] of Object.entries({
    id: 64, name: 64, description: 600, category: 32, author: 80, version: 64, minHostVersion: 64,
  })) {
    const value = manifest[key];
    if (value !== undefined && (typeof value !== "string" || [...value].length > length ||
        /[\x00-\x08\x0b-\x1f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(value))) {
      diagnostics.push({ pointer: "/" + key, severity: "error", message: "需要有效文本，最多 " + length + " 个字符" });
    }
  }
  if (typeof manifest.id !== "string" || !ID_RE.test(manifest.id) || manifest.id.startsWith("tellev.")) {
    diagnostics.push({ pointer: "/id", severity: "error", message: `插件 ID '${manifest.id}' 格式不合法` });
  }
  if (manifest.official !== undefined && manifest.official !== false) {
    diagnostics.push({ pointer: "/official", severity: "error", message: "市场只接受第三方插件，请移除 official 字段" });
  }
  if (typeof manifest.name !== "string" || !manifest.name.trim() || manifest.name.length > 64) {
    diagnostics.push({ pointer: "/name", severity: "error", message: "插件名称不能为空且不超过 64 字" });
  }
  if (typeof manifest.version !== "string" || !SEMVER_RE.test(manifest.version)) {
    diagnostics.push({ pointer: "/version", severity: "error", message: `版本号 '${manifest.version}' 必须遵循 SemVer` });
  }
  if (manifest.minHostVersion !== undefined && (typeof manifest.minHostVersion !== "string" || !SEMVER_RE.test(manifest.minHostVersion))) {
    diagnostics.push({ pointer: "/minHostVersion", severity: "error", message: "minHostVersion 必须遵循 SemVer" });
  }

  checkRelPath(absDir, manifest.main, "/main", diagnostics);
  checkRelPath(absDir, manifest.ui, "/ui", diagnostics);
  if (!manifest.main && !manifest.ui) {
    diagnostics.push({ pointer: "/", severity: "error", message: "需要 main 或 ui 入口" });
  }

  if (manifest.lifecycle !== undefined && !["on_demand", "eager", "background_events"].includes(manifest.lifecycle)) {
    diagnostics.push({ pointer: "/lifecycle", severity: "error", message: "未知的插件加载策略" });
  }
  if (typeof manifest.main === "string" && manifest.main && !diagnostics.some(d => d.pointer === "/main")) {
    const mainFull = path.resolve(absDir, manifest.main);
    if (fs.existsSync(mainFull)) {
      try {
        const code = fs.readFileSync(mainFull, "utf8");
        new vm.Script(`(function(module, exports, ctx) {\n${code}\n})`, { filename: manifest.main });
      } catch (err) {
        diagnostics.push({ pointer: "/main", severity: "error", message: `JS 语法检查失败: ${err.message}` });
      }
    }
  }

  for (const field of ["provides", "requires", "optional"]) {
    const arr = manifest[field] || [];
    if (!Array.isArray(arr)) {
      diagnostics.push({ pointer: `/${field}`, severity: "error", message: `${field} 必须为数组` });
      continue;
    }
    arr.forEach((svc, i) => {
      if (typeof svc !== "string" || !SERVICE_RE.test(svc) || (field === "provides" && svc.startsWith("host."))) {
        diagnostics.push({ pointer: `/${field}/${i}`, severity: "error", message: `服务名 '${svc}' 格式不合法` });
      }
    });
  }

  if (manifest.serviceSpecs !== undefined && !Array.isArray(manifest.serviceSpecs)) {
    diagnostics.push({ pointer: "/serviceSpecs", severity: "error", message: "serviceSpecs 必须为数组" });
  } else {
    (manifest.serviceSpecs || []).forEach((spec, i) => {
      if (typeof spec?.name !== "string" || !SERVICE_RE.test(spec.name) || spec.name.startsWith("host.")) {
        diagnostics.push({ pointer: `/serviceSpecs/${i}/name`, severity: "error", message: "服务名不合法或属于宿主保留空间" });
      }
    });
  }

  const perms = Array.isArray(manifest.permissions) ? manifest.permissions : [];
  if (new Set(perms).size !== perms.length || perms.length > 40) {
    diagnostics.push({ pointer: "/permissions", severity: "error", message: "请移除重复权限，最多声明 40 项" });
  }
  if (manifest.ui && !perms.includes("ui.register")) {
    diagnostics.push({ pointer: "/permissions", severity: "error", message: "独立页面需要声明 ui.register" });
  }
  if (manifest.permissions !== undefined && !Array.isArray(manifest.permissions)) {
    diagnostics.push({ pointer: "/permissions", severity: "error", message: "permissions 必须为数组" });
  }
  if (Array.isArray(perms)) {
    perms.forEach((p, i) => {
      if (!VALID_PERMS.has(p)) {
        diagnostics.push({ pointer: `/permissions/${i}`, severity: "error", message: `未知权限名 '${p}'` });
      }
    });
  }

  const { listens = [], publishes = [] } = manifest;
  if (!Array.isArray(publishes) || publishes.some(name =>
    typeof name !== "string" || !name.trim() || HOST_EVENTS.has(name) || name === "*")) {
    diagnostics.push({ pointer: "/publishes", severity: "error", message: "请声明可发布的自定义事件" });
  } else if (publishes.length && !perms.includes("events")) {
    diagnostics.push({ pointer: "/permissions", severity: "error", message: "发布事件需要声明 events" });
  }
  if (!Array.isArray(listens) || listens.some(name => typeof name !== "string" || !name.trim())) {
    diagnostics.push({ pointer: "/listens", severity: "error", message: "listens 需要事件名称数组" });
  } else {
    const requireSubscription = permission => {
      if (!perms.includes(permission)) diagnostics.push({
        pointer: "/permissions", severity: "error", message: "订阅所列事件需要声明 " + permission
      });
    };
    if (listens.length) requireSubscription("events");
    if (listens.some(name => CHAT_EVENTS.has(name))) requireSubscription("chat.read");
    if (listens.some(name => PHONE_EVENTS.has(name))) requireSubscription("wechat.read");
    if (listens.some(name => MEDIA_EVENTS.has(name))) requireSubscription("media");
    if (listens.includes("character.changed")) requireSubscription("character.read");
  }
  const seenUiIds = new Set();
  const { uiContributions: entries = [] } = manifest;
  if (!Array.isArray(entries)) {
    diagnostics.push({ pointer: "/uiContributions", severity: "error", message: "uiContributions 需要数组" });
  } else entries.forEach((ui, i) => {
    const pointer = "/uiContributions/" + i;
    const error = (field, message) => diagnostics.push({ pointer: pointer + "/" + field, severity: "error", message });
    if (!ui || typeof ui !== "object" || Array.isArray(ui)) {
      diagnostics.push({ pointer, severity: "error", message: "每项 UI 声明需要一个对象" });
      return;
    }
    if (typeof ui.id !== "string" || !ui.id.trim() || seenUiIds.has(ui.id)) error("id", "请指定唯一的插槽贡献 ID");
    seenUiIds.add(ui.id);
    if (!VALID_SLOTS.has(ui.slot)) error("slot", "宿主没有此插槽 " + ui.slot);
    if (typeof ui.label !== "string" || !ui.label.trim()) error("label", "请输入显示文字");
    if (ui.type && !VALID_UI_TYPES.has(ui.type)) {
      diagnostics.push({ pointer: pointer + "/type", severity: "warning", message: "未知 UI 类型 " + ui.type });
    }
    for (const key of ["type", "icon", "badge", "description", "action", "target"]) {
      if (ui[key] !== undefined && typeof ui[key] !== "string") error(key, "需要字符串");
    }
    if (ui.order !== undefined && (!Number.isInteger(ui.order) || ui.order < -2147483648 || ui.order > 2147483647)) {
      error("order", "顺序需要 32 位整数");
    }
    if (ui.metadata !== undefined && (!ui.metadata || typeof ui.metadata !== "object" || Array.isArray(ui.metadata))) {
      error("metadata", "插槽 metadata 需要对象");
    }
    const target = ui.target ?? "";
    if (typeof target !== "string") return;
    if (ui.type === "widget") {
      if (ui.action !== "open_ui") error("action", "内嵌组件需要 open_ui");
      if (ui.slot === "chat.message.menu" || ui.slot === "chat.background") {
        error("slot", "请给内嵌组件选择可展开的插槽");
      }
    }
    switch (ui.action ?? "") {
      case "open_ui":
        if (!target && !manifest.ui) error("target", "请指定插件页面路径或声明 ui");
        if (target) checkRelPath(absDir, target, pointer + "/target", diagnostics);
        break;
      case "emit_event":
        if (!target.trim() || target === "*" || HOST_EVENTS.has(target)) error("target", "请选择可发布的自定义事件");
        if (!perms.includes("events")) error("action", "发布事件需要声明 events");
        break;
      case "invoke_action": case "":
        if (!manifest.main) error("action", "注册点击动作需要 main 脚本");
        break;
      default: error("action", "未知插槽动作 " + ui.action);
    }
  });
  if (Array.isArray(entries) && entries.length > 0 && !perms.includes("ui.register")) {
    diagnostics.push({ pointer: "/permissions", severity: "error", message: "使用插槽需要声明 ui.register" });
  }

  return {
    valid: diagnostics.every((d) => d.severity !== "error"),
    manifest,
    diagnostics,
  };
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, "/")}` || process.argv[1]?.endsWith("validate-plugin.mjs")) {
  const target = process.argv[2];
  const asJson = process.argv.includes("--json");
  if (!target) {
    console.error("Usage: node validate-plugin.mjs <plugin-dir> [--json]");
    process.exit(2);
  }
  const result = validatePluginDir(target);
  if (asJson) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    if (result.valid) {
      console.log(`PASS: ${result.manifest.id}@${result.manifest.version} (${result.manifest.name})`);
    } else {
      console.error(`FAIL: ${target}`);
    }
    for (const d of result.diagnostics) {
      console.log(`  [${d.severity.toUpperCase()}] ${d.pointer} - ${d.message}`);
    }
  }
  process.exit(result.valid ? 0 : 1);
}
