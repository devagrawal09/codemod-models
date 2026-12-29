// Synthetic native package shipping, built with the real migration and Nitro.
// Run in a loopback-only Linux namespace. A C compiler is needed for the tiny N-API fixture.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { dirname, join, resolve } from "node:path";

const [scratch, deps, workflow, baseline] = process.argv.slice(2);
assert.ok(scratch && deps && workflow && ["red", "green"].includes(baseline),
  "usage: node native-optionals-parity.mjs <empty scratch> <prepared Vite/Nitro node_modules> <workflow dir> <red|green>");
const app = resolve(scratch, "app");
const out = resolve(scratch, "isolated");
assert.ok(!existsSync(app) && !existsSync(out), "use fresh scratch");
const dependencyDir = resolve(deps);
function write(dir, file, data) {
  const path = join(dir, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, typeof data === "string" ? data : JSON.stringify(data));
}
function run(cmd, args, cwd, env = process.env) {
  const result = spawnSync(cmd, args, { cwd, stdio: "inherit", env });
  assert.equal(result.status, 0, `${cmd} ${args.join(" ")}`);
}

write(app, "package.json", {
  name: "native-opt-fixture", private: true, type: "module",
  scripts: { build: "next build" },
  dependencies: { next: "16.2.11", react: "19.2.7", "react-dom": "19.2.7", "fixture-node-loader": "1.0.0" },
  devDependencies: { typescript: "5.9.3" },
});
write(app, "app/layout.jsx", "export default function Layout({children}) { return <html><body>{children}</body></html> }");
write(app, "app/page.jsx", `import { result } from "fixture-node-loader";
export const dynamic = "force-dynamic";
export default function Page() { return <h1>{result()}</h1> }`);
run(process.env.CODEMOD_CLI || "codemod", ["workflow", "run", "-w", resolve(workflow), "-t", app, "--no-interactive",
  "--allow-dirty", "--disable-analytics", "--param", "install=false", "--param", "finalize=false"], app);
const bridge = join(app, "src/start/server-externals.ts");
assert.ok(existsSync(bridge), "the generated project contains the bridge");
// Red: substitute only the vanilla Round 3 generated stand-in, so the two builds
// differ by the stand-in under test and not by generated page or config.
if (baseline === "red") {
  assert.ok(process.env.BASELINE_STAND_IN);
  cpSync(process.env.BASELINE_STAND_IN, bridge);
}

const modules = join(app, "node_modules");
mkdirSync(modules);
for (const entry of readdirSync(dependencyDir)) {
  if (entry.startsWith(".")) continue;
  symlinkSync(join(dependencyDir, entry), join(modules, entry), "dir");
}
const closure = join(modules, ".pnpm", "fixture-node-loader@1.0.0", "node_modules");
const owner = join(closure, "fixture-node-loader");
const platform = join(closure, "@fixture", "payload");
write(owner, "package.json", { name: "fixture-node-loader", version: "1.0.0", type: "module", main: "index.js",
  optionalDependencies: { "@fixture/payload": "1.0.0", "@fixture/uninstalled": "1.0.0", "@fixture/not-required": "1.0.0", "@fixture/plain-js": "1.0.0", "@fixture/ambient": "1.0.0" } });
write(owner, "index.js", `import { createRequire as nodeRequire } from "node:module";
const require = nodeRequire(import.meta.url);
export function result() {
  let guard;
  try { require("@fixture/uninstalled"); } catch (error) { guard = error.code === "MODULE_NOT_FOUND" ? "optional absent" : "unexpected"; }
  return require("@fixture/payload") + " / " + guard;
}
// None is invoked at runtime. The static native target in NODE_PATH does not belong to this install.
export function maybe() {
  const dynamic = "@fixture/not-required";
  return [require("@fixture/plain-js"), require("@fixture/ambient"), require(dynamic), require("./local.node")];
}
`);
const nativeSource = `#include <stddef.h>
typedef void *napi_env;
typedef void *napi_value;
extern int napi_create_string_utf8(napi_env, const char*, size_t, napi_value*);
napi_value napi_register_module_v1(napi_env env, napi_value exports) {
  napi_value text;
  napi_create_string_utf8(env, "native addon OK", (size_t)-1, &text);
  return text;
}`;
write(platform, "package.json", { name: "@fixture/payload", version: "1.0.0", main: "binding.node" });
write(scratch, "binding.c", nativeSource);
run(process.env.CC || "cc", ["-shared", "-fPIC", "-o", join(platform, "binding.node"), resolve(scratch, "binding.c")], scratch);
const unused = join(closure, "@fixture", "not-required");
write(unused, "package.json", { name: "@fixture/not-required", version: "1.0.0", main: "binding.node" });
cpSync(join(platform, "binding.node"), join(unused, "binding.node"));
cpSync(join(platform, "binding.node"), join(owner, "local.node"));
const ambientDir = resolve(scratch, "ambient-node-path");
const ambient = join(ambientDir, "@fixture", "ambient");
write(ambient, "package.json", { name: "@fixture/ambient", version: "1.0.0", main: "binding.node" });
cpSync(join(platform, "binding.node"), join(ambient, "binding.node"));
const plain = join(closure, "@fixture", "plain-js");
write(plain, "package.json", { name: "@fixture/plain-js", version: "1.0.0", main: "index.cjs" });
write(plain, "index.cjs", "module.exports = 'plain';");
symlinkSync(owner, join(modules, "fixture-node-loader"), "dir");
assert.equal(createRequire(join(owner, "index.js"))("@fixture/payload"), "native addon OK");
assert.throws(() => createRequire(join(app, "package.json")).resolve("@fixture/payload"), { code: "MODULE_NOT_FOUND" });
const buildEnv = { ...process.env, NODE_PATH: ambientDir };
run(process.execPath, ["-e", `const req = require("node:module").createRequire(${JSON.stringify(join(owner, "index.js"))}); if (req.resolve("@fixture/ambient") !== ${JSON.stringify(join(ambient, "binding.node"))}) process.exit(1);`], app, buildEnv);
run(process.execPath, [join(dependencyDir, "vite/bin/vite.js"), "build"], app, buildEnv);
cpSync(join(app, ".output"), out, { recursive: true });
const deployed = join(out, "server/node_modules/@fixture");
assert.equal(existsSync(join(deployed, "payload/binding.node")), baseline === "green", "only green should ship native dependency");
for (const name of ["not-required", "uninstalled", "plain-js", "ambient"]) assert.ok(!existsSync(join(deployed, name)), `do not ship ${name}`);

const socket = createServer();
await new Promise(resolve => socket.listen(0, "127.0.0.1", resolve));
const port = socket.address().port;
await new Promise((resolve) => socket.close(resolve));
const { NODE_PATH: _ignored, ...env } = process.env;
const child = spawn(process.execPath, ["server/index.mjs"],
  { cwd: out, env: { ...env, PORT: String(port), HOST: "127.0.0.1", NITRO_HOST: "127.0.0.1" }, stdio: "inherit" });
const exit = new Promise(resolve => child.once("exit", resolve));
try {
  let response;
  for (let attempt = 0; attempt < 80; attempt++) {
    try { response = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(4000) }); break; }
    catch { await new Promise(resolve => setTimeout(resolve, 125)); }
  }
  assert.ok(response, "copied production server should boot");
  const body = await response.text();
  assert.equal(response.status, baseline === "green" ? 200 : 500);
  if (baseline === "green") assert.match(body, /native addon OK \/ optional absent/);
  assert.ok(readFileSync(join(out, "server/index.mjs"), "utf8").length > 0);
  console.log(JSON.stringify({ baseline, deployedArtifactOnly: true, status: response.status,
    native: baseline === "green", missingOptionalStillMissing: true, unrelatedNativeAbsent: true, plainOptionalAbsent: true, ambientOptionalAbsent: true }));
} finally {
  child.kill("SIGINT");
  await exit;
}
