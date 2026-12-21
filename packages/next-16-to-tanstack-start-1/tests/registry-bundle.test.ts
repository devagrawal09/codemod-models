// What the Codemod Registry would get, and whether it runs: stage the package
// (tests/tools/stage-registry.mjs), run `codemod publish` against a local HTTP server that stands
// in for the registry (nothing leaves the machine; the token is a placeholder), unpack the upload
// outside the repo and run its bundled workflow.ts on a small app. The bundle inlines the models
// and their npm dependencies, so a module-level binding that is reassigned (as minimatch's caches
// were) fails here and not in the monorepo runs.
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { fixtureApp } from "./harness.ts";

const PACKAGE = fileURLToPath(new URL("..", import.meta.url));
const CLI = process.env.CODEMOD_BINARY ?? join(PACKAGE, "..", "..", "node_modules", ".bin", "codemod");

/** Run `codemod publish dir` against a local stand-in for the registry; the multipart body it sent. */
async function capturePublish(dir: string, home: string): Promise<{ status: number | null; log: string; parts: Map<string, Buffer>; url: string }> {
  const bodies: { url: string; type: string; body: Buffer }[] = [];
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      bodies.push({ url: req.url ?? "", type: String(req.headers["content-type"] ?? ""), body: Buffer.concat(chunks) });
      res.setHeader("content-type", "application/json");
      res.statusCode = 503;
      res.end(JSON.stringify({ error: "local capture only" }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const registry = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const env = { ...process.env, HOME: home, XDG_CONFIG_HOME: home, XDG_DATA_HOME: home, XDG_CACHE_HOME: home, CODEMOD_REGISTRY_URL: registry, CODEMOD_AUTH_TOKEN: "local-capture-placeholder", DO_NOT_TRACK: "1", CI: "1" };
  const child = spawn(CLI, ["publish", dir, "--disable-analytics"], { env, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  child.stdout.on("data", (c) => (log += c));
  child.stderr.on("data", (c) => (log += c));
  const status = await new Promise<number | null>((resolve) => child.on("exit", resolve));
  server.close();
  assert.equal(bodies.length, 1, `one upload expected\n${log}`);
  const [{ url, type, body }] = bodies;
  const boundary = `--${/boundary=(.+)$/.exec(type)![1]}`;
  const parts = new Map<string, Buffer>();
  for (let at = body.indexOf(boundary); at !== -1;) {
    const next = body.indexOf(boundary, at + boundary.length);
    if (next === -1) break;
    const part = body.subarray(at + boundary.length + 2, next - 2);
    const headEnd = part.indexOf("\r\n\r\n");
    const name = /name="([^"]+)"/.exec(part.subarray(0, headEnd).toString())![1];
    parts.set(name, part.subarray(headEnd + 4));
    at = next;
  }
  return { status, log, parts, url };
}

function listFiles(dir: string, base = dir): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? listFiles(join(dir, entry.name), base) : [relative(base, join(dir, entry.name))]);
}

test("the registry upload holds only the workflow, its modules and the public docs, and its bundle runs outside the repository", { timeout: 300_000 }, async () => {
  const root = mkdtempSync(join(tmpdir(), "next-to-start-registry-"));
  try {
    const stage = join(root, "stage");
    execFileSync(process.execPath, [join(PACKAGE, "tests/tools/stage-registry.mjs"), stage], { encoding: "utf8" });
    const home = join(root, "home");
    mkdirSync(home);
    const { parts, url, log } = await capturePublish(stage, home);

    const manifest = JSON.parse(parts.get("manifest")!.toString());
    assert.equal(manifest.name, "next-to-tanstack-start");
    assert.equal(url, "/api/v1/registry/packages/next-to-tanstack-start");
    assert.deepEqual(manifest.registry, { access: "public", visibility: "public" });
    const version = JSON.parse(readFileSync(join(PACKAGE, "package.json"), "utf8")).version;
    assert.equal(manifest.version, version, "registry/codemod.yaml and package.json versions differ");

    const unpacked = join(root, "unpacked");
    mkdirSync(unpacked);
    writeFileSync(join(root, "package.tar.gz"), parts.get("packageFile")!);
    execFileSync("tar", ["-xzf", join(root, "package.tar.gz"), "-C", unpacked]);
    const uploaded = listFiles(unpacked);
    for (const file of uploaded) {
      assert.ok(/^(workflow\.ts|codemod\.yaml|package\.json|README\.md|EXTENDING\.md|GAPS\.md|[a-z-]+\.ts|stand-ins\.generated\.ts|migration\/[a-z-]+\.ts)$/.test(file), `unexpected file in the upload: ${file}`);
    }
    assert.ok(uploaded.includes("README.md") && uploaded.includes("EXTENDING.md"), uploaded.join(", "));
    const bundle = readFileSync(join(unpacked, "workflow.ts"), "utf8");
    // The bundle's own imports head the file; later `import` lines are text the workflow emits.
    const header = bundle.slice(0, bundle.search(/^(?!import |$)/m));
    const imports = [...header.matchAll(/^import .* from "([^"]+)";$/gm)].map((m) => m[1]);
    assert.ok(imports.includes("codemod/workflow"), header);
    assert.deepEqual(imports.filter((spec) => !spec.startsWith("codemod/") && !spec.startsWith("node:")), [], "the bundle imports a package");
    assert.doesNotMatch(bundle, /\/Users\/|\/home\//, "the bundle names an absolute path");

    const app = join(root, "app");
    for (const [path, text] of Object.entries(fixtureApp({ "app/blog/[slug]/page.tsx": "export default async function Post({ params }: { params: Promise<{ slug: string }> }) {\n  const { slug } = await params;\n  return <p>{slug}</p>;\n}\n" }))) {
      mkdirSync(dirname(join(app, path)), { recursive: true });
      writeFileSync(join(app, path), text);
    }
    const run = spawnSync(CLI, ["workflow", "run", "-w", unpacked, "-t", app, "--allow-dirty", "--no-interactive", "--disable-analytics", "--param", "install=false", "--param", "finalize=false"], {
      cwd: root, encoding: "utf8", env: { ...process.env, HOME: home, XDG_CONFIG_HOME: home, XDG_DATA_HOME: home, CODEMOD_RUN_STORE: "memory", CI: "1", DO_NOT_TRACK: "1" },
    });
    assert.equal(run.status, 0, `${log}\n${run.stdout}\n${run.stderr}`);
    assert.match(`${run.stdout}${run.stderr}`, /Moved the target to TanStack Start \(\d+ routes\): 0 flags/);
    assert.ok(listFiles(app).includes("src/routes/blog/$slug/index.tsx"), listFiles(app).join(", "));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
