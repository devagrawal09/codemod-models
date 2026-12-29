import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, posix } from "node:path";
import { test } from "node:test";
import { getFileInfo } from "prettier";
import { fixtureApp, manifest, runFixture } from "./harness.ts";

type Input = Parameters<typeof fixtureApp>[0];
type Flags = { file: string; line?: number; why: string }[];

async function migrate(files: Input, target = fixtureApp(files), params?: Parameters<typeof runFixture>[1]) {
  const run = await runFixture(target, params);
  assert.equal(run.status, "succeeded", run.error ?? undefined);
  const changes = run.changes;
  const after = { ...target, ...changes };
  for (const file of Object.keys(after)) if (after[file] == null) delete after[file];
  const { flagged: flags = [], report } = run.output as {
    flagged?: Flags;
    report?: { issues: { id: string; done: string; locations: { file: string; line?: number }[] }[] };
  };
  return { after, changes, flags, report };
}

const styledPage = `import { Ticket } from "./ticket";
export default function Home() {
  return <><p className="stamp">Outside</p><Ticket /></>;
}`;
const styledFile = "app/ticket.tsx";
const literalStyle = `"use client";
export function Ticket() {
  return <section>
    <p className="stamp">Inside</p>
    <style jsx>{\`.stamp:hover { color: rgb(19, 71, 113); }\`}</style>
  </section>;
}`;
const styledFlag = ({ file, why }: Flags[number]) =>
  file === styledFile && /styled.?jsx|style jsx|scop(?:e|ing)/i.test(why);

test("styled JSX: literal scoped style is compiled, not just restated as a global selector", async () => {
  const { after, changes, flags } = await migrate({ [styledFile]: literalStyle, "app/page.tsx": styledPage });
  assert.ok(!flags.some(styledFlag), JSON.stringify(flags.filter(styledFlag)));
  const source = after[styledFile] ?? "";
  const config = Object.entries(changes).filter(([path]) => /vite\.config|styled.?jsx/i.test(path)).map(([, text]) => text).join("\n");
  const lowered = !/<style\s+jsx\b/.test(source) && /jsx-[\w-]+|styled-jsx\/style/.test(source);
  const compiler = /styled-jsx\/(?:babel|style)|styledJsx/i.test(config) && /\bplugins?\b|transform/i.test(config);
  assert.ok(lowered || compiler, "no scoped transform in source or Vite build");
  assert.match(source, /(?:19,\s*71,\s*113|className)/, "the affected component survives");
});

test("styled JSX: opaque CSS expression beside a literal still needs a diagnostic", async () => {
  const ambiguous = literalStyle.replace("</section>", `<style jsx>{unknownStyles()}</style>\n  </section>`)
    .replace("export function Ticket", "declare function unknownStyles(): string;\nexport function Ticket");
  const unsupportedLine = ambiguous.split("\n").findIndex(line => line.includes("<style jsx>{unknownStyles")) + 1;
  const { flags } = await migrate({ [styledFile]: ambiguous, "app/page.tsx": styledPage });
  assert.ok(flags.some(flag => styledFlag(flag) && flag.line === unsupportedLine), JSON.stringify(flags));
});

const fontFile = "app/label-font.ts";
const fontUse = (adjust: boolean) => `import { Lora as Label } from "next/font/google";
export const label = Label({ subsets: ["latin"], weight: "600", variable: "--fixture-label-font", adjustFontFallback: ${adjust} });
`;

for (const adjust of [true, false]) {
  test(`Google fonts: delivery is explicit when needed; fallback adjustment ${adjust ? "requested" : "disabled"}`, async () => {
    const { after, changes, flags, report } = await migrate({
      [fontFile]: fontUse(adjust),
      "app/page.tsx": `import { label } from "./label-font";
export default function Home() { return <p className={label.className}>Label</p>; }`,
    });
    const css = Object.entries(after).filter(([path]) => path.endsWith(".css")).map(([, text]) => text).join("\n");
    assert.match(css, /--fixture-label-font\s*:/, "keep the caller's font variable");
    // A URL in a build-time download plugin isn't a browser fetch. Check both
    // the plugin invocation and its asset emission, and inspect document/CSS
    // URLs independently so a simultaneous remote link still needs a warning.
    const remote = Object.entries(changes).some(([path, text]) => /(?:\.css|\.tsx|\.jsx|\.html)$/.test(path) &&
      /https:\/\/fonts\.(?:googleapis|gstatic)\.com/.test(text ?? ""));
    const buildAssets = Object.entries(changes).some(([path, text]) => /vite\.config/.test(path) &&
      /googleFonts\(\[.*Lora/.test(text ?? "")) && /this\.emitFile\(/.test(after["src/start/google-fonts.ts"] ?? "");
    const fontDiagnostics = [
      ...flags.filter(({ file }) => file === fontFile).map(({ why }) => why),
      ...(report?.issues ?? []).filter(({ locations }) => locations.some(({ file }) => file === fontFile))
        .map(({ id, done }) => `${id}: ${done}`),
    ];
    const warnsDelivery = fontDiagnostics.some(why => /remote|self.host|third.party|external|offline|googleapis/i.test(why));
    const localFace = [...css.matchAll(/@font-face\s*\{([^}]*)\}/gi)].some(([, face]) =>
      face && /font-family\s*:[^;]*Lora/i.test(face) && /url\((?![^)]*https?:)/i.test(face)) ||
      Object.values(changes).some(text => /(?:import|@import)\s*["']@fontsource(?:-variable)?\/lora\b/.test(text ?? ""));
    const notesMetrics = fontDiagnostics.some(why => /metric|adjustFontFallback|size-adjust/i.test(why));
    const emitsMetrics = ["size-adjust", "ascent-override", "descent-override"].every(property =>
      new RegExp(`\\b${property}\\s*:`).test(css));
    if (adjust && !emitsMetrics) assert.ok(notesMetrics, "requested fallback metrics were silently omitted");
    if (!adjust) assert.ok(!notesMetrics && !emitsMetrics, "respect intentionally disabled fallback adjustment");
    assert.ok(remote ? warnsDelivery : localFace || buildAssets || warnsDelivery, "neither self-hosting evidence nor a delivery warning");
  });
}

const rootConfig = "next.config.mjs";
const alias = "@fixture/swatch";
const toSwatch = "./design/swatch.mjs";
const usesAlias = {
  "app/page.tsx": `import swatch from "${alias}";
export default function Home() { return <p>{swatch}</p>; }`,
  "design/swatch.mjs": `export default "CERULEAN_SWATCH";`,
};
function aliasCode(changes: Record<string, string | null>) {
  return Object.entries(changes).filter(([file]) => /(?:vite|app(?:\.runtime)?)\.config\.|(?:alias|turbopack).*\.[cm]?[jt]s$/i.test(file))
    .map(([, text]) => text ?? "").join("\n");
}
function literalAliasPresent(changes: Record<string, string | null>) {
  const code = aliasCode(changes);
  return code.includes(alias) && code.includes("design/swatch.mjs") &&
    /resolveAlias|\balias\b/.test(code);
}

test("Turbopack: a literal relative resolveAlias carries over without asking for manual translation", async () => {
  const { changes, flags } = await migrate({ ...usesAlias,
    [rootConfig]: `export default { turbopack: { resolveAlias: { "${alias}": "${toSwatch}" } } };`,
  });
  assert.ok(literalAliasPresent(changes), "no target resolver/config carries the alias and relative target");
  assert.ok(!flags.some(({ file, why }) => file === rootConfig && /resolveAlias|Turbopack/i.test(why)), JSON.stringify(flags));
});

test("Turbopack: an effective alias from a nested spread is retained or its unproved source is diagnosed", async () => {
  const config = `const palette = { resolveAlias: { "${alias}": "${toSwatch}" } };
  export default { turbopack: { ...palette, resolveAlias: { ...palette.resolveAlias, "@fixture/other": "./design/other.mjs" } } };`;
  const { default: source } = await import(`data:text/javascript,${encodeURIComponent(config)}`);
  assert.equal(source.turbopack.resolveAlias[alias], toSwatch, "JavaScript source control");
  const { changes, flags } = await migrate({ ...usesAlias, [rootConfig]: config, "design/other.mjs": 'export default "amber";' });
  const output = aliasCode(changes);
  const hasFlags = flags.some(({ file, why }) => file === rootConfig && /alias|spread|Turbopack/i.test(why));
  const carriesNested = literalAliasPresent(changes) && output.includes("@fixture/other") && output.includes("design/other.mjs");
  assert.ok(carriesNested || hasFlags, "nested alias was silently dropped");
});

test("Turbopack: browser-only aliases are not silently made unconditional", async () => {
  const { changes, flags } = await migrate({ ...usesAlias,
    [rootConfig]: `export default { turbopack: { resolveAlias: { "${alias}": { browser: "${toSwatch}" } } } };`,
  });
  const code = aliasCode(changes);
  const warns = flags.some(({ file, why }) => file === rootConfig && /alias|Turbopack|condition/i.test(why));
  // A retained "browser" constraint is evidence only if target code consumes it, not if it just forwards default.
  const targetReadsBrowser = Object.entries(changes).some(([file, text]) =>
    /vite\.config|alias/i.test(file) && /(?:\.browser\b|["']browser["']\s*\]|conditions:.{0,80}browser)/s.test(text ?? ""));
  assert.ok(warns || (code.includes(alias) && targetReadsBrowser), "no applicable alias and no warning");
});

test("moved config: inherited relative import still resolves from its source or is diagnosed", async () => {
  const app = "sites/gallery";
  const config = `import tone from "./settings/tone.mjs";
export default {
  turbopack: { resolveAlias: { "${alias}": "${toSwatch}" } },
  env: { GALLERY_TONE: tone },
};`;
  const target = {
    "package.json": JSON.stringify({ name: "workspace", private: true, workspaces: ["sites/*"] }),
    [rootConfig]: config,
    "settings/tone.mjs": 'export default "ROOT_TONE";',
    [`${app}/settings/tone.mjs`]: 'export default "WRONG_APP_TONE";',
    ...Object.fromEntries(Object.entries(fixtureApp(usesAlias)).map(([path, text]) => [`${app}/${path}`, text])),
  };
  const { after, changes, flags } = await migrate({}, target, { params: { app, install: false, finalize: false } });
  const configs = Object.entries(changes).filter(([file, text]) => file.startsWith(`${app}/`) &&
    /config\.[cm]?[jt]s$/.test(file) && text?.includes("GALLERY_TONE"));
  const readsRootTone = configs.some(([file, text]) => {
    const imports = Array.from((text ?? "").matchAll(/(?:from|import)\s*["']([^"']+)["']/g), match => match[1]!);
    return imports.some(specifier => {
      const path = posix.normalize(posix.join(posix.dirname(file), specifier));
      if (path === rootConfig) return true;
      return /ROOT_TONE/.test(after[path] ?? after[`${path}.mjs`] ?? "");
    }) || /ROOT_TONE/.test(text ?? "");
  });
  const warns = flags.some(({ file, why }) => /(?:next|app(?:\.runtime)?)\.config\./.test(file) &&
    /(?:import|resolv|relocat|roots?)/i.test(why) && /tone\.mjs|GALLERY_TONE|relocat/i.test(why));
  assert.ok(readsRootTone || warns, "moved config silently resolves the decoy module or loses the import");
  assert.equal(after[rootConfig], config, "parent configuration remains available for siblings");
});

for (const authored of [false, true]) {
  test(`404: ${authored ? "keep the authored root alternative" : "supply a missing default"}`, async () => {
    const missing = "app/not-found.tsx";
    const { changes } = await migrate(authored ? {
      [missing]: `export default function Lost() { return <h1>FIREFLY_MISSING</h1>; }`,
    } : {});
    const routes = Object.entries(changes).filter(([path]) => path.startsWith("src/routes/") || path === "src/router.tsx")
      .map(([, text]) => text).join("\n");
    const defaultUI = /404:\s*This page could not be found|<NextError\s+statusCode=\{404\}|(?:import|from).*default.?not.?found/i.test(routes);
    if (authored) {
      assert.match(routes, /["'][^"'\n]+\/not-found(?:\.[jt]sx?)?["']|FIREFLY_MISSING/, "authored component is wired, not just mentioned in comments");
      assert.ok(!defaultUI, "migration installed a default in addition to the author's root alternative");
    } else {
      assert.ok(/notFoundComponent|defaultNotFoundComponent/.test(routes),
        "unmatched routes use the target router default instead of the source default");
    }
  });
}

const vitestPackage = manifest({ devDependencies: { vitest: "4.1.0" }, scripts: { test: "vitest run" } });
const vitestFiles = () => ({
  "package.json": vitestPackage,
  "app/link.test.tsx": `import Link from "next/link";
import { expect, test } from "vitest";
test("can import a link", () => expect(Link).toBeDefined());`,
});

test("Vitest: implicit config does not load Vite's production router/Nitro plugins", async () => {
  const { after } = await migrate(vitestFiles());
  const path = Object.keys(after).find(file => /^vitest\.config\.[cm]?[jt]s$/.test(file));
  assert.ok(path, "Vitest falls back to vite.config when it has no separate config");
  const config = after[path] ?? "";
  assert.match(config, /next.*link|start\/next|paths/i, "Vitest retains the migrated module resolver");
  assert.doesNotMatch(config, /(?:from|import)\s*\(?\s*["'][^"']*(?:vite\.config|app\.config|@tanstack\/react-start\/plugin|nitro\/vite)/i);
  assert.doesNotMatch(config, /\b(?:tanstackStart|nitro)\s*\(/i);
});

test("Vitest: authored plugin, environment, and test globs survive alongside new aliases", async () => {
  const path = "vitest.config.mts";
  const { after } = await migrate({
    ...vitestFiles(),
    [path]: `import { defineConfig } from "vitest/config";
export default defineConfig({
  plugins: [{ name: "vitest-only" }],
  test: { environment: "node", include: ["app/**/link.test.tsx"] },
});`,
  });
  assert.match(after[path] ?? "", /vitest-only/);
  assert.match(after[path] ?? "", /environment\s*:\s*["']node["']/);
  assert.ok(after[path]?.includes("app/**/link.test.tsx"));
  assert.match(after[path] ?? "", /next.*link|start\/next|paths/i, "authored config also resolves migrated imports");
  assert.ok(!Object.hasOwn(after, "vitest.config.ts"), "a competing config may shadow the authored one");
});

test("Vitest: an authored config selected explicitly by the package script keeps its selection", async () => {
  const config = "checks/specs.config.mts";
  const { after } = await migrate({
    ...vitestFiles(),
    "package.json": manifest({ devDependencies: { vitest: "4.1.0" }, scripts: { test: `vitest run --config=${config}` } }),
    [config]: 'export default { plugins: [{ name: "explicit-config-witness" }], test: { globals: true } };',
  });
  const pkg = JSON.parse(after["package.json"] ?? "") as { scripts: { test: string } };
  assert.ok(pkg.scripts.test.includes(config), pkg.scripts.test);
  assert.match(after[config] ?? "", /explicit-config-witness/);
});

function checkIgnored(ignores: Record<string, string | null>, probes: readonly string[]) {
  const root = mkdtempSync(join(tmpdir(), "ignore-"));
  try {
    const git = (args: string[], input?: string) => {
      const result = spawnSync("git", ["-c", "gc.auto=0", ...args], { cwd: root, input, encoding: "utf8", env: { ...process.env, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null" } });
      assert.ifError(result.error);
      return result;
    };
    assert.equal(git(["init", "-q"]).status, 0);
    for (const [file, text] of Object.entries(ignores)) if (file.endsWith(".gitignore") && text) {
      mkdirSync(dirname(join(root, file)), { recursive: true });
      writeFileSync(join(root, file), text);
    }
    const result = git(["-c", "core.excludesFile=/dev/null", "check-ignore", "--no-index", "--stdin"], probes.join("\n") + "\n");
    assert.ok(result.status === 0 || result.status === 1, result.stderr);
    return new Set(result.stdout.trim().split("\n").filter(Boolean));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

for (const [label, pattern, whole] of [
  ["whole", "/.next/\n", true],
  ["negated", "/.next/*\n!/.next/checked-in.json\n", false],
  ["partial", "/.next/cache/\n", false],
  ["unrelated", "/archive/.next/\n", false],
] as const) {
  test(`ignore rules: transfer only proved output ignores (${label})`, async () => {
    const files = { ".gitignore": `${pattern}/personal-notes/\n` };
    const sample = ["server/index.mjs", "public/app.css", "checked-in.json"];
    const before = checkIgnored(files, sample.map(path => `.next/${path}`));
    assert.equal(before.size === sample.length, whole, "source ignore semantics checked by Git");
    const { after } = await migrate(files);
    const probes = [...sample.map(path => `.output/${path}`), "personal-notes/example", "archive/.output/example"];
    const ignored = checkIgnored(after, probes);
    assert.ok(ignored.has("personal-notes/example"));
    if (whole) assert.ok(sample.every(path => ignored.has(`.output/${path}`)), `lost proved output ignore: ${after[".gitignore"]}`);
    else assert.ok(!ignored.has(".output/checked-in.json"), `new broad ignore hides a path not ignored at source: ${after[".gitignore"]}`);
    assert.ok(!ignored.has("archive/.output/example"), "do not infer that a namesake directory is a build output");
  });
}

test("ignore rules: a root-anchored workspace ignore transfers only to the selected app", async () => {
  const selected = "sites/gallery";
  const sibling = "sites/warehouse";
  const target = {
    ".gitignore": `/${selected}/.next/\n/${sibling}/.next/cache/\n`,
    "package.json": JSON.stringify({ name: "workspace", private: true, workspaces: ["sites/*"] }),
    [`${sibling}/package.json`]: manifest({ name: "warehouse" }),
    ...Object.fromEntries(Object.entries(fixtureApp({ "package.json": manifest({ name: "gallery" }) }))
      .map(([path, text]) => [`${selected}/${path}`, text])),
  };
  const source = [`${selected}/.next/server/index.mjs`, `${sibling}/.next/server/index.mjs`];
  assert.deepEqual([...checkIgnored(target, source)], [source[0]]);
  const { after } = await migrate({}, target, { params: { app: selected, install: false, finalize: false } });
  const output = source.map(path => path.replace("/.next/", "/.output/"));
  assert.deepEqual([...checkIgnored(after, output)], [output[0]]);
});

for (const pattern of ["/.next/\n", "/.next/*\n!/.next/reviewed.json\n"]) {
  test(`formatter ignores transfer only proved output scope (${pattern.includes("!") ? "negated" : "whole"})`, async () => {
    const root = mkdtempSync(join(tmpdir(), "formatter-ignore-"));
    try {
      const path = ".prettierignore";
      const file = join(root, path);
      const probe = (name: string) => getFileInfo(join(root, name), { ignorePath: file });
      writeFileSync(file, pattern);
      const expected = (await probe(".next/reviewed.json")).ignored;
      assert.equal(expected, !pattern.includes("!"), "source Prettier ignore control");
      const { after } = await migrate({ [path]: pattern });
      writeFileSync(file, after[path] ?? "");
      assert.equal((await probe(".output/reviewed.json")).ignored, expected);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
}

const getFile = "app/echo/route.ts";
const connectionImport = `import { connection as waitForRequest } from "next/server";\n`;
const liveGet = `export async function GET() {
  await waitForRequest();
  return new Response("LIVE_HANDLER");
}
`;
const connectionFlags = (flags: Flags) => flags.filter(({ why }) => /\bconnection(?:\(\))?\b/i.test(why));

test("connection: a direct awaited call in an exported app route handler resolves", async () => {
  const { after, flags } = await migrate({ [getFile]: connectionImport + liveGet });
  assert.ok(!connectionFlags(flags).some(flag => flag.file === getFile), JSON.stringify(flags));
  const handler = after[getFile] ?? "";
  assert.match(handler, /LIVE_HANDLER/);
  if (/\bwaitForRequest\s*\(/.test(handler)) {
    const specifier = /import\s*\{[^}]*\bconnection\s+as\s+waitForRequest\b[^}]*\}\s*from\s*["']([^"']+)["']/.exec(handler)?.[1];
    const file = specifier?.startsWith(".") ? posix.normalize(posix.join(posix.dirname(getFile), specifier)) : "src/start/next/server";
    const shim = after[file ?? ""] ?? after[`${file}.ts`] ?? "";
    assert.match(shim, /export\s+(?:(?:async\s+)?function\s+connection\b|(?:const|let)\s+connection\b|\{[^}]*\bconnection\b)/);
  }
});

test("connection: a live export does not clear a different non-handler use of the same import", async () => {
  const source = `${connectionImport}${liveGet}
export async function nonHandler() {
  await waitForRequest();
}
`;
  const line = source.split("\n").findLastIndex(s => s.includes("await waitForRequest")) + 1;
  const { flags } = await migrate({ [getFile]: source });
  assert.ok(connectionFlags(flags).some(flag => flag.file === getFile && flag.line === line), JSON.stringify(flags));
});

test("connection: a Client Component call outside a request stays diagnosed", async () => {
  const path = "app/toggle.tsx";
  const { flags } = await migrate({
    [path]: `"use client";
${connectionImport}export function Toggle() { return <button onClick={() => waitForRequest()}>Toggle</button>; }
`,
    "app/page.tsx": 'import { Toggle } from "./toggle"; export default function Page() { return <Toggle />; }',
  });
  assert.ok(connectionFlags(flags).some(flag => flag.file === path), JSON.stringify(flags));
});

test("connection: a valid Next Server Component isn't covered by the live route handler proof", async () => {
  const path = "app/page.tsx";
  const { flags } = await migrate({
    [path]: `${connectionImport}export default async function Home() {
  await waitForRequest();
  return <p>Prepared at request time in Next</p>;
}`,
    [getFile]: connectionImport + liveGet,
  });
  assert.ok(connectionFlags(flags).some(flag => flag.file === path), JSON.stringify(flags));
  assert.ok(!connectionFlags(flags).some(flag => flag.file === getFile), "the real handler still works");
});

test("retained asset URLs are still diagnosed inside a module that had another edit", async () => {
  const path = "app/archive-card.tsx";
  const input = `import Image from "next/image";
export function ArchiveCard() {
  return <article><Image src="/thumb.png" width={8} height={8} alt="" />
    <a href="/_next/static/lagoon.js">Archived script</a>
    <a href="/assets/lagoon.js">Ordinary script</a></article>;
}`;
  const { after, changes, flags } = await migrate({
    "app/page.tsx": 'import { ArchiveCard } from "./archive-card"; export default function Home() { return <ArchiveCard />; }',
    [path]: input,
    "public/archive.html": '<a href="/_next/data/archive.json">Archive data</a>',
  });
  assert.ok(typeof changes[path] === "string" && !/from\s*["']next\/image["']/.test(changes[path]), "fixture must actually edit the same file");
  const warnings = flags.filter(({ why }) => /\/_next\//.test(why));
  assert.ok(warnings.some(flag => flag.file === "public/archive.html"), JSON.stringify(warnings));
  if (after[path]?.includes("/_next/static/lagoon.js")) {
    const lines = [input, after[path]].map(text => text.split("\n").findIndex(line => line.includes("/_next/static/lagoon.js")) + 1);
    const warned = warnings.filter(flag => flag.file === path);
    assert.ok(warned.length > 0 && warned.every(flag => lines.includes(flag.line ?? -1)), JSON.stringify(warnings));
  }
});

test("recursive and unanchored git ignores must not hide nested authored output directories", async () => {
  for (const pattern of ["**/.next/", ".next/", ".next"]) {
    const files = { ".gitignore": `${pattern}\n` };
    const { after } = await migrate(files);
    const probes = [".output/server/index.mjs", "archive/.output/notes.md"];
    assert.deepEqual([...checkIgnored(after, probes)], [probes[0]], pattern);
  }
});

test("a recursive ESLint rule covers the migrated output, not authored nested output", async () => {
  const { ESLint } = await import("eslint");
  const { after } = await migrate({ "eslint.config.mjs": `export default [{ ignores: ["**/.next/**"] }];` });
  const { default: config } = await import(`data:text/javascript,${encodeURIComponent(after["eslint.config.mjs"]!)}`);
  const lint = new ESLint({ overrideConfigFile: true, overrideConfig: config });
  assert.equal(await lint.isPathIgnored(".output/root.js"), true);
  assert.equal(await lint.isPathIgnored("archive/.output/kept.js"), false);
});
