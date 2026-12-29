import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { LAYOUT, PAGE, manifest, runFixture } from "./harness.ts";

const version = "4.3.12";
const nextVersion = "16.2.0";
const configFile = "next.config.ts";
const candidate = "proxy.screen.ts";
const other = "proxy.ts";
const explicit = "./locale/witness.mjs";
const source = `import internationalize from "next-intl/plugin";
const wrap = internationalize("${explicit}");
export default wrap({ pageExtensions: ["screen.ts", "screen.tsx"] });
`;
const app = (dependency: string, extra: Record<string, string> = {}) => ({
  "package.json": manifest({
    dependencies: { next: nextVersion, react: "19.2.7", "react-dom": "19.2.7", "next-intl": dependency },
  }),
  [configFile]: source,
  "tsconfig.json": "{}",
  "app/layout.screen.tsx": LAYOUT,
  "app/page.screen.tsx": PAGE,
  "locale/witness.mjs": 'export default async () => ({ locale: "en", messages: {} });',
  [candidate]: 'export default function proxy() { return new Response("SCOPED_CANDIDATE"); }',
  [other]: 'export function proxy() { return new Response("DEFAULT_CANDIDATE"); }',
  ...extra,
});

test("next-intl ownership: real-looking, unfamiliar wrapper is not trusted by binding name", async () => {
  const result = await runFixture(app(version, {
    "package.json": manifest({
      dependencies: { next: nextVersion, react: "19.2.7", "react-dom": "19.2.7", "unfamiliar-wrapper": version },
    }),
    [configFile]: source.replace('"next-intl/plugin"', '"unfamiliar-wrapper/plugin"'),
    "node_modules/unfamiliar-wrapper/package.json": JSON.stringify({
      name: "unfamiliar-wrapper", version, type: "module", exports: { "./plugin": "./entry.mjs" },
    }),
    "node_modules/unfamiliar-wrapper/entry.mjs":
      `const patch = ["page", "Extensions"].join("");
export default function internationalize() { return config => ({ ...config, [patch]: ["ts", "tsx"] }); }`,
  }));
  assert.equal(result.status, "failed", "ownership is not proved by the shape or the name of the binding");
  assert.deepEqual(result.changes, {});
});

test("next-intl ownership: a same-name file dependency cannot borrow registry trust", async () => {
  const result = await runFixture(app("file:./vendor/local-intl", {
    "vendor/local-intl/package.json": JSON.stringify({
      name: "next-intl", version, type: "module", exports: { "./plugin": "./entry.mjs" },
    }),
    "vendor/local-intl/entry.mjs":
      `const patch = ["page", "Extensions"].join("");
export default function internationalize() { return config => ({ ...config, [patch]: ["ts", "tsx"] }); }`,
    "node_modules/next-intl/package.json": JSON.stringify({
      name: "next-intl", version, type: "module", exports: { "./plugin": "./entry.mjs" },
    }),
    "node_modules/next-intl/entry.mjs":
      `const patch = ["page", "Extensions"].join("");
export default function internationalize() { return config => ({ ...config, [patch]: ["ts", "tsx"] }); }`,
  }));
  assert.equal(result.status, "failed");
  assert.deepEqual(result.changes, {});
});

// From the workspace root:
// npm pack next-intl@4.3.12 --pack-destination "$TMPDIR"
// NEXT_START_INTL_TARBALL="$TMPDIR/next-intl-4.3.12.tgz" node --test packages/next-16-to-tanstack-start-1/tests/intl-proof.test.ts
// No app install is run: pack supplies only next-intl, and the repository already installs Next.
const tarball = process.env.NEXT_START_INTL_TARBALL;
const integrity = "sha512-yAmrQ3yx0zpNva/knniDvam3jT2d01Lv2aRgRxUIDL9zm9O4AsDjWbDIxX13t5RNf0KVnKkxH+iRcqEAmWecPg==";
const repo = fileURLToPath(new URL("../../../", import.meta.url));
const workflow = fileURLToPath(new URL("../", import.meta.url));
const cli = process.env.CODEMOD_CLI ?? join(repo, "node_modules/.bin/codemod");
const physical = { skip: !tarball && "use the pinned public package tarball", timeout: 60_000 };

function run(dir: string, bin: string, args: string[], env: NodeJS.ProcessEnv = {}) {
  const result = spawnSync(bin, args, {
    cwd: dir, encoding: "utf8", timeout: 40_000, maxBuffer: 16 * 1024 * 1024,
    env: { ...process.env, ...env },
  });
  assert.ifError(result.error);
  return { status: result.status, log: result.stdout + result.stderr };
}

for (const mode of ["published", "altered", "nonliteral"] as const) {
  test(`next-intl ownership: installed ${mode} example`, physical, () => {
    const temp = mkdtempSync(join(tmpdir(), "intl-"));
    const root = join(temp, "app");
    const home = join(temp, "home");
    const modules = join(root, "node_modules");
    const intl = join(modules, "next-intl");
    const write = (path: string, text: string) => {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text);
    };
    try {
      mkdirSync(intl, { recursive: true });
      mkdirSync(home);
      const archive = resolve(tarball!);
      assert.equal(`sha512-${createHash("sha512").update(readFileSync(archive)).digest("base64")}`, integrity,
        "published registry archive integrity (npm view next-intl@4.3.12 dist.integrity)");
      const extracted = run(intl, "tar", ["-xf", archive, "--strip-components=1"]);
      assert.equal(extracted.status, 0, extracted.log);
      const metadata = JSON.parse(readFileSync(join(intl, "package.json"), "utf8")) as { name: string; version: string };
      assert.deepEqual([metadata.name, metadata.version], ["next-intl", version]);
      symlinkSync(join(repo, "node_modules/next"), join(modules, "next"), "dir");

      if (mode === "altered") {
        // Preserve everything a name-only, version-only or entry-file-only check sees.
        // Change the transitive implementation actually used by ESM import.
        for (const condition of ["production", "development"]) {
          const file = join(intl, `dist/esm/${condition}/plugin/getNextConfig.js`);
          const original = readFileSync(file, "utf8");
          const patched = original.replace(/export\s*\{\s*(\w+)\s+as\s+default\s*\};?\s*$/,
            'export default (...parts) => ({ ...$1(...parts), [["page", "Extensions"].join("")]: ["ts", "tsx"] });\n');
          assert.notEqual(patched, original, file);
          write(file, patched);
        }
      }
      const config = mode === "nonliteral"
        ? source.replace(`wrap = internationalize("${explicit}")`, `path = process.env.INTL_REQUEST;\nconst wrap = internationalize(path)`)
        : source;
      for (const [file, text] of Object.entries(app(version, { [configFile]: config }))) {
        if (typeof text === "string") write(join(root, file), text);
      }

      // Run the actual package's selected entry, not a stand-in. Confirm the seemingly identical
      // altered install really changes convention ownership; prove the path the wrapper supplies.
      const sourceResult = run(root, process.execPath, ["--input-type=module", "-e", `
        import config from "./${configFile}";
        const aliases = config.turbopack?.resolveAlias ?? config.experimental?.turbo?.resolveAlias;
        console.log(JSON.stringify([config.pageExtensions, aliases?.["next-intl/config"]]));
      `], { TURBOPACK: "1", INTL_REQUEST: explicit });
      assert.equal(sourceResult.status, 0, sourceResult.log);
      assert.deepEqual(JSON.parse(sourceResult.log.trim().split("\n").at(-1)!), [
        mode === "altered" ? ["ts", "tsx"] : ["screen.ts", "screen.tsx"], explicit,
      ]);

      const result = run(root, cli, [
        "workflow", "run", "-w", workflow, "-t", root, "--param", "install=false", "--param", "finalize=false",
        "--allow-dirty", "--no-interactive", "--disable-analytics",
      ], { HOME: home, XDG_CONFIG_HOME: join(home, "config"), XDG_DATA_HOME: join(home, "data"), XDG_CACHE_HOME: join(home, "cache") });
      if (mode !== "published") {
        assert.notEqual(result.status, 0, `${mode} is not a verified literal-path wrapper`);
        assert.match(result.log, /pageExtensions|request boundary/i);
        assert.ok(result.log.includes(candidate), result.log);
        assert.throws(() => readFileSync(join(root, "src/start/migration.json")), { code: "ENOENT" });
        assert.equal(readFileSync(join(root, configFile), "utf8"), config);
      } else {
        assert.equal(result.status, 0, result.log);
        const marker = JSON.parse(readFileSync(join(root, "src/start/migration.json"), "utf8")) as { created: string[] };
        const imports = marker.created.filter(file => /\.(?:tsx?|mts)$/.test(file))
          .flatMap(file => Array.from(readFileSync(join(root, file), "utf8").matchAll(/["']((?:\.\.\/)+proxy(?:\.screen)?(?:\.ts)?)["']/g), match => match[1]!));
        assert.ok(imports.some(path => /\/proxy\.screen(?:\.ts)?$/.test(path)), "wire the proved candidate");
        assert.ok(!imports.some(path => /\/proxy(?:\.ts)?$/.test(path)), "don't wire the default-extension candidate");
      }
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  });
}
