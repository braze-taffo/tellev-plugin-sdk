import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Script } from "node:vm";
import { inflateRawSync } from "node:zlib";

const root = fileURLToPath(new URL("../../", import.meta.url));
const skill = "skills/tellev-plugin-developer";
function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), "tellev sdk 独立 "));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const installed = join(cwd, "copied skill");
  // Copy files separately so Windows keeps non-ASCII paths on Node 22 as well.
  const source = join(root, skill);
  for (const item of readdirSync(source, { recursive: true, withFileTypes: true })) {
    if (!item.isFile()) continue;
    const file = join(item.parentPath, item.name);
    const destination = join(installed, relative(source, file));
    mkdirSync(dirname(destination), { recursive: true });
    copyFileSync(file, destination);
  }
  function run(tool, args, success = true) {
    const p = spawnSync(process.execPath, [join(installed, "scripts", tool + "-plugin.mjs"), ...args],
      { cwd, encoding: "utf8", timeout: 15000 });
    assert.equal(p.status, success ? 0 : 1, p.stdout + p.stderr);
    return p.stdout + p.stderr;
  }
  return { cwd, run };
}

// Read the local records written by the CLI. Use only the known templates shipped in this repository.
function unpack(file) {
  const zip = readFileSync(file);
  const entries = new Map();
  let pos = 0;
  while (zip.readUInt32LE(pos) === 0x04034b50) {
    assert.equal(zip.readUInt16LE(pos + 8), 8);
    const size = zip.readUInt32LE(pos + 18);
    const nameEnd = pos + 30 + zip.readUInt16LE(pos + 26);
    const start = nameEnd + zip.readUInt16LE(pos + 28);
    const name = zip.toString("utf8", pos + 30, nameEnd);
    const data = inflateRawSync(zip.subarray(start, start + size));
    assert.equal(data.length, zip.readUInt32LE(pos + 22));
    assert.ok(!entries.has(name));
    entries.set(name, data);
    pos = start + size;
  }
  assert.equal(zip.readUInt32LE(pos), 0x02014b50);
  assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50);
  assert.equal(zip.readUInt16LE(zip.length - 12), entries.size);
  return entries;
}

for (const kind of ["basic", "service", "app"]) {
  test("Skill folder alone creates, validates and packages " + kind, async t => {
    const { cwd, run } = fixture(t);
    const id = "author." + kind;
    const project = "plugin 试用";
    const display = "测试 " + kind;
    const args = [id, display, "--template", kind, "--out", project, "--author", "Demo"];
    run("create", args);
    const { valid, manifest } = JSON.parse(run("validate", [project, "--json"]));
    assert.ok(valid);
    assert.equal(manifest.id, id);
    assert.equal(manifest.name, display);
    assert.equal(manifest.author, "Demo");
    assert.equal(manifest.minHostVersion, "2.0.0");
    assert.equal(manifest.official, undefined);
    const output = "dist/result.tvplugin";
    run("package", [project, output]);
    const pkg = unpack(join(cwd, output));
    assert.deepEqual([...pkg.keys()].sort(), ["main.js", "manifest.json", ...(kind === "app" ? ["ui/index.html"] : [])]);
    for (const [name, contents] of pkg) assert.deepEqual(contents, readFileSync(join(cwd, project, name)));
    const handlers = new Map(), events = [], permissions = new Set(manifest.permissions);
    const store = new Map();
    const ctx = {
      plugin: manifest, permissions: { check: p => permissions.has(p) },
      ui: { onAction: (key, handler) => handlers.set(key, handler) },
      provide: (key, handler) => handlers.set(key, handler),
      emit: (key, params) => events.push({ key, params }),
      storage: {
        get: key => store.get(key), set: (key, val) => store.set(key, val),
        session: sid => ({ get: k => store.get(sid + k), set: (k,v) => store.set(sid + k, v) }),
      },
    };
    new Script(pkg.get("main.js").toString() + "\nmodule.exports.activate(ctx);")
      .runInNewContext({ module: { exports: {} }, ctx }, { timeout: 1000 });
    if (kind === "basic") {
      assert.deepEqual(manifest.permissions, ["ui.register"]);
      const entry = manifest.uiContributions[0];
      assert.equal(entry.label, display);
      assert.ok(handlers.get(entry.target)().insertText.length > 0);
    } else {
      assert.deepEqual([...handlers.keys()].sort(), manifest.provides.slice().sort());
      assert.ok(manifest.provides.every(name => name.startsWith(id + ".")));
      if (kind === "service") {
        const increase = handlers.get(id + ".addScore");
        assert.equal((await increase({ sessionId: "a", delta: 100 })).score, 100);
        assert.equal(events[0].key, manifest.publishes[0]);
        assert.equal(handlers.get(id + ".getScore")({sessionId: "b"}).score, 0);
        permissions.delete("storage");
        assert.ok((await increase({ sessionId: "a" })).needsStorage);
      } else {
        const ui = pkg.get(manifest.ui).toString();
        const nodes = {title: {}, count: {}, add: {}, close: {}, notice: {}};
        const bridge = { call: (key, params) => handlers.get(key)(params) };
        await new Script(ui.split("<script>")[1].split("</script>")[0]).runInNewContext({
          document: { getElementById: id => nodes[id] }, window: { tellev: bridge },
        }, {timeout: 1000});
        assert.equal(nodes.title.textContent, display);
        assert.equal(nodes.count.textContent, 0);
        await nodes.add.onclick();
        assert.equal(nodes.count.textContent, 1);
        permissions.delete("storage");
        await nodes.add.onclick();
        assert.ok(nodes.add.disabled && nodes.notice.textContent);
      }
    }
    const entry = join(cwd, project, "main.js");
    writeFileSync(entry, "user changes");
    run("create", args, false);
    assert.equal(readFileSync(entry, "utf8"), "user changes");
  });
}

test("invalid projects cannot create a package or overwrite source", t => {
  const { cwd, run } = fixture(t);
  for (const id of ["tellev.host", "../my-plugin", "A B", "x"]) run("create", [id, "Test"], false);
  run("create", ["author.test", "Draft"]);
  const project = "plugins/author.test";
  const pkg = "dist/bad.tvplugin";
  run("package", [project, project + "/self.tvplugin"], false);
  run("package", [project, "dist/main.js"], false);
  const config = join(cwd, project, "manifest.json");
  const current = JSON.parse(readFileSync(config));
  for (const patch of [
    { main: "../outside.js" }, { main: "" }, { main: "MAIN.js" },
    { permissions: ["ui.register", "ui.register"] }, { official: true },
    { uiContributions: [], permissions: [], ui:"main.js" }, { description:"x".repeat(601) },
  ]) {
    writeFileSync(config, JSON.stringify({ ...current, ...patch }));
    run("package", [project, pkg], false);
  }
  writeFileSync(config, JSON.stringify(current));
  writeFileSync(join(cwd, project, ".env"), "ignored test data");
  run("package", [project, pkg], false);
  assert.equal(existsSync(join(cwd, pkg)), false);
});
