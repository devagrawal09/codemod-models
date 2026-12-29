// Every stand-in, and the vite.config.ts, app.config.ts, src/server.ts and src/router.tsx the migration
// writes, typecheck under two sets of strict compiler flags, including noUncheckedIndexedAccess.
// Types come from what this repository installs (vite, srvx, rolldown, Node). The
// packages it doesn't install (TanStack Query, nitro...) are stubbed: each name a module imports is an
// untyped value and type, except the type guards our code narrows with (isRedirect, isNotFound,
// isValidElement), which keep their real signatures. tests/tools/stand-in-runtime.mjs runs the same check
// with every package installed.
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";

import { STAND_IN_FILES } from "../stand-ins.generated.ts";
import { migrate } from "./harness.ts";
import { strictReport, strictTypecheck } from "./tools/strict-typecheck.mjs";

const pkg = dirname(dirname(fileURLToPath(import.meta.url)));
const require = createRequire(import.meta.url);

/**
 * Diagnostics only a stub causes, which real types wouldn't: an untyped function called with type arguments
 * (TS2347), callback parameters that get no type from it (TS7006, TS7031),
 * and three types built from stubbed ones, each
 * by file: the browser's action Callback (from React's Flight client), Form's submit event (from React's
 * FormHTMLAttributes) and ImageProps (from React's ImgHTMLAttributes, which then has an index signature).
 * The same files typecheck with no exception in tests/tools/stand-in-runtime.mjs.
 */
const STUB_ONLY = (line: string) =>
  /error TS(2347|7006|7031):/.test(line) ||
  /^src\/start\/action-references\.browser\.ts\(\d+,\d+\): error TS2349:/.test(line) ||
  /^src\/start\/next\/form\.tsx\(\d+,\d+\): error TS18046: 'event'/.test(line) ||
  /^src\/start\/next\/image-component\.tsx\(\d+,\d+\): error TS4111: Property 'onLoad'/.test(line);

/** A migrated app that writes the plugins vite.config can carry: proxy.ts with public files, runtime reads, an action, instrumentation. */
const FIXTURE = {
  "reset.d.ts": `import "@total-typescript/ts-reset";\n`,
  "next.config.ts": `export default { outputFileTracingIncludes: { "/api/data": ["./content/**"] } };\n`,
  "proxy.ts": `import { NextResponse, type NextRequest } from "next/server";\nexport const config = { matcher: ["/admin/:path*"] };\nexport function proxy(request: NextRequest) {\n  return NextResponse.redirect(new URL("/login", request.url));\n}\n`,
  "public/admin/report.txt": "report\n",
  "content/a.txt": "a\n",
  "app/api/data/route.ts": `import { readFileSync } from "node:fs";\nimport { join } from "node:path";\nexport function GET() {\n  return new Response(readFileSync(join(process.cwd(), "content", "a.txt"), "utf8"));\n}\n`,
  "app/actions.ts": `"use server";\nexport async function save(value: string, form: FormData) {\n  return value + String(form.get("note") ?? "");\n}\n`,
  "app/form/page.tsx": `import { save } from "../actions";\nexport default function Page() {\n  return <form action={async (form: FormData) => { "use server"; await save("x", form); }} />;\n}\n`,
  "instrumentation.ts": `export async function register() {}\n`,
};

/** Every file under `dir` whose name matches. */
function filesUnder(dir: string, names: RegExp): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path, names) : names.test(name) ? [path] : [];
  });
}

/** The real signatures of the guards our code narrows with; everything else a stub exports is untyped. */
const GUARDS: Record<string, string> = {
  isRedirect: "export declare function isRedirect(value: unknown): value is Response & { options: any };",
  isNotFound: "export declare function isNotFound(value: unknown): value is { routeId?: string; data?: unknown };",
  isValidElement: "export declare function isValidElement(value: unknown): value is { type: any; props: any; key: string | null };",
  // An app's registered router types routesById as its generated route tree: an object type with no index
  // signature (the fixture's FileRoutesById). The rest stays untyped; a stand-in that reads another member adds it here.
  // An interface, as the generated tree's is: an object literal type would get an implicit index signature.
  useRouter: `interface StubRoutesById { readonly __root__: { options: { staticData?: {} } } }\nexport declare function useRouter(options?: any): { routesById: StubRoutesById; ${
    ["navigate", "resolveRedirect", "history", "buildLocation", "subscribe", "preloadRoute", "load", "isServer", "invalidate", "getMatchedRoutes", "basepath", "options", "state", "serverSsr", "latestLocation", "looseRoutesById", "routeTree"]
      .map((name) => `${name}: any;`).join(" ")} };`,
};

const resolvesHere = (specifier: string) => {
  const name = specifier.startsWith("@") ? specifier.split("/").slice(0, 2).join("/") : specifier.split("/")[0];
  for (const request of [specifier, `${name}/package.json`]) {
    try {
      require.resolve(request, { paths: [pkg] });
      return true;
    } catch {
      // Try the next.
    }
  }
  return false;
};

/**
 * Stubs for the bare specifiers `files` import that this repository doesn't install: a module that exports
 * each name imported from it (or read from its namespace import), as an untyped value and an untyped
 * (generic) type. A module whose names can't be read (`export *`, an import() not destructured) is a
 * shorthand module.
 */
function stubModules(files: string[], read: (path: string) => string, startCore?: string): string {
  const modules = new Map<string, { names: Set<string>; open: boolean; default: boolean }>();
  const module = (specifier: string) => {
    let entry = modules.get(specifier);
    if (!entry) modules.set(specifier, (entry = { names: new Set(), open: false, default: false }));
    return entry;
  };
  const named = (clause: string) =>
    clause.split(",").map((part) => part.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0]?.trim() ?? "").filter((name) => /^[\w$]+$/.test(name));
  for (const file of files) {
    // Comments left out: one may quote an import.
    const text = read(file).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    for (const [, clause = "", specifier = ""] of text.matchAll(/^\s*import\s+(?:type\s+)?([^;"']*?)\s+from\s+["']([^"']+)["']/gm)) {
      const entry = module(specifier);
      const braces = clause.match(/\{([^}]*)\}/);
      if (braces) for (const name of named(braces[1] ?? "")) entry.names.add(name);
      const head = clause.replace(/\{[^}]*\}/, "").replace(/,\s*$/, "").trim();
      const namespace = head.match(/\*\s+as\s+([\w$]+)/)?.[1];
      // A namespace import: the names are the members the file reads from it.
      if (namespace) for (const [, name = ""] of text.matchAll(new RegExp(`\\b${namespace.replace("$", "\\$")}\\.([\\w$]+)`, "g"))) entry.names.add(name);
      if (/^[\w$]+/.test(head)) entry.default = true;
    }
    for (const [, clause = "", specifier = ""] of text.matchAll(/export\s+(?:type\s+)?\{([^}]*)\}\s+from\s+["']([^"']+)["']/g))
      for (const name of named(clause)) module(specifier).names.add(name);
    for (const [, specifier = ""] of text.matchAll(/export\s+\*\s+(?:as\s+[\w$]+\s+)?from\s+["']([^"']+)["']/g)) module(specifier).open = true;
    for (const [, specifier = ""] of text.matchAll(/^\s*import\s+["']([^"']+)["']/gm)) module(specifier);
    // Do not let an enclosing function's opening brace swallow the first binding.
    for (const [, clause, specifier = "", member] of text.matchAll(/(?:\{([^{}]*)\}\s*=\s*)?await\s+import\(\s*["']([^"']+)["']\s*\)(\)\.[\w$]+)?/g)) {
      const entry = module(specifier);
      if (clause !== undefined) for (const name of named(clause.replace(/:\s*[\w$]+/g, ""))) entry.names.add(name);
      else if (member) entry.names.add(member.slice(2));
      else entry.open = true;
    }
  }
  const out = [
    "// Stubs for packages this repository doesn't install (tests/strict-typecheck.test.ts).",
    "interface TrustedHTML {}",
    "declare namespace JSX {\n  interface IntrinsicElements { [name: string]: any }\n  interface Element {}\n  interface ElementChildrenAttribute { children: {} }\n}",
  ];
  for (const [specifier, entry] of [...modules].sort(([a], [b]) => a.localeCompare(b))) {
    // The two adapter probes must each use their selected core, not the installed default.
    if (specifier.startsWith(".") || specifier.startsWith("node:") ||
        (resolvesHere(specifier) && !(startCore && specifier === "@tanstack/react-start"))) continue;
    if (entry.open) {
      out.push(`declare module ${JSON.stringify(specifier)};`);
      continue;
    }
    const body = [...entry.names].sort().map((name) =>
      startCore && specifier === "@tanstack/react-start" && (name === "createServerFn" || name === "createServerOnlyFn")
        ? `export { ${name} } from ${JSON.stringify(startCore)};`
        : GUARDS[name] ?? `export declare const ${name}: any;\nexport type ${name}<A = any, B = any, C = any, D = any, E = any> = any;`);
    if (entry.default) body.push("declare const stub: any;\nexport default stub;");
    out.push(`declare module ${JSON.stringify(specifier)} {\n${body.join("\n")}\n}`);
  }
  return `${out.join("\n")}\n`;
}

test("every stand-in and the generated vite.config.ts, app.config.ts, src/server.ts and src/router.tsx typecheck under the strictest flags and the fixture's", async () => {
  const out = await migrate(FIXTURE);
  // In the OS temp directory, never inside the package (a folder in a git worktree changes runtime-file
  // inference, and one left behind gets committed), with node_modules linked to the repository's so modules
  // resolve as they do here (vite, srvx, rolldown, @types/node). Removed on failure and on interruption too.
  // Its real path: tsc reports files by their real path, and on macOS os.tmpdir() is a symlink (/var to
  // /private/var), so a symlinked path would match none of its errors to our files and the test would pass on anything.
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "strict-typecheck-")));
  const cleanup = () => rmSync(dir, { recursive: true, force: true });
  const onSignal = (signal: NodeJS.Signals) => {
    cleanup();
    process.kill(process.pid, signal);
  };
  process.once("exit", cleanup);
  process.once("SIGINT", onSignal);
  process.once("SIGTERM", onSignal);
  try {
    symlinkSync(join(pkg, "..", "..", "node_modules"), join(dir, "node_modules"), "dir");
    // The real router infers useLocation from its registered tree. There is no
    // generator in this fast check; supply a typed root rather than an unresolved import.
    const written: Record<string, string> = {
      "src/routeTree.gen.ts": `import { createRootRoute } from "@tanstack/react-router";\nexport const routeTree = createRootRoute();\n`,
    };
    for (const [path, text] of Object.entries({ ...FIXTURE, ...out })) if (typeof text === "string") written[path] = text;
    // Every stand-in the workflow can write, not only the ones this fixture uses; the ones it wrote as written
    // (formatted: prettier at 80 columns once moved an import's specifier off the line its @ts-ignore covers).
    for (const [path, text] of Object.entries(STAND_IN_FILES)) written[`src/start/${path}`] ??= text;
    for (const [path, text] of Object.entries(written)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), text);
    }
    assert.ok(written["vite.config.ts"]?.includes("runtimeFileReads()"), "the fixture's vite.config carries the runtime-file reads");
    assert.ok(written["vite.config.ts"]?.includes("staticProxyDev"), "and the public-file guard");
    // Next explicitly permits undefined here even with exactOptionalPropertyTypes.
    writeFileSync(join(dir, "src/start/metadata-inputs.ts"), `import type { Metadata } from "./metadata";
export const examples: Metadata[] = [
  { referrer: undefined, appleWebApp: undefined, robots: undefined, formatDetection: undefined },
  { appleWebApp: { title: undefined, startupImage: { url: "/splash", media: undefined } } },
  { formatDetection: { telephone: undefined } },
  { robots: { "max-snippet": undefined, googleBot: { follow: undefined } } },
];
`);
    const checked = [
      ...filesUnder(join(dir, "src/start"), /\.tsx?$/),
      ...["vite.config.ts", "app.config.ts", "src/server.ts", "src/router.tsx", "src/routeTree.gen.ts", "app/actions.ts"].map((path) => join(dir, path)),
    ];
    // A positive control: a file with a type error the check must report, in every flag set. Without it, a check
    // that matched none of tsc's errors to our files (as a symlinked temp path once made it) would pass on anything.
    const probe = join(dir, "src/start/strict-typecheck-probe.ts");
    writeFileSync(probe, "export const probe: string = 1;\n");
    const stubs = join(dir, "stubbed-modules.d.ts");
    writeFileSync(stubs, stubModules(checked, (path) => written[relative(dir, path)] ?? ""));
    const result = strictTypecheck(dir, [...checked, probe], { extra: [stubs, join(dir, "reset.d.ts")] });
    for (const [name, errors] of Object.entries(result)) {
      assert.ok(errors.some((error) => /^src\/start\/strict-typecheck-probe\.ts\(1,14\): error TS2322:/.test(error)), `${name}: the check sees an error in our files`);
      result[name] = errors.filter((error) => !STUB_ONLY(error) && !error.startsWith("src/start/strict-typecheck-probe.ts"));
    }
    const report = strictReport(result);
    if (process.env.STRICT_TYPECHECK_REPORT) writeFileSync(process.env.STRICT_TYPECHECK_REPORT, report);
    assert.equal(report, "");

    // React Start re-exports the builder's types directly from its pinned client core. Use both the
    // generator's default adapter (1.170.0) and the newer compatible adapter an app can keep (1.170.1).
    // The broad pass above used to omit the RPC facade altogether and stub createServerFn as any.
    const facade = join(dir, "app/actions.ts");
    const source = written["app/actions.ts"] ?? "";
    assert.match(source, /createServerFn\(\{ method: "POST" \}\)/);
    for (const [adapter, core] of [["1.170.0", "@tanstack/start-client-core"], ["1.170.1", "start-client-core-typecheck-current"]] as const) {
      assert.ok(import.meta.resolve(core), `real client core types for adapter ${adapter} are installed`);
      writeFileSync(stubs, stubModules(checked, (path) => written[relative(dir, path)] ?? "", core));
      const actionReport = strictReport(strictTypecheck(dir, [facade], { extra: [stubs, join(dir, "reset.d.ts")] }));
      assert.equal(actionReport, "", `React Start ${adapter}: ${actionReport}`);
    }
    // The input is still validated by decodeActionArgs, not by this identity function or a Start option.
    // The TypeScript change must erase to the exact previous facade at runtime.
    const before = source.replace("(data: unknown) => data", "(data: unknown[] | FormData) => data");
    assert.notEqual(before, source);
    const js = (code: string) => ts.transpileModule(code, {
      compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, verbatimModuleSyntax: true },
    }).outputText;
    assert.equal(js(source), js(before));
  } finally {
    cleanup();
    process.off("exit", cleanup);
    process.off("SIGINT", onSignal);
    process.off("SIGTERM", onSignal);
  }
});

// the fixture formats with prettier at its default 80 columns, which wrapped static-proxy.ts's
// `import { … } from "./static-proxy-path.ts"` over four lines: the @ts-ignore above it covered `import {` only,
// and its typecheck failed with TS5097 on the specifier (an app without allowImportingTsExtensions). The
// migration formats stand-ins with the app's formatter, which this suite doesn't run, so it checks what
// makes the comment safe under any formatter: the statement it covers is one line within 80 columns.
test("every @ts-ignore or @ts-expect-error in a stand-in covers one statement on one line within 80 columns", () => {
  const unsafe: string[] = [];
  for (const [path, text] of Object.entries(STAND_IN_FILES)) {
    const lines = text.split("\n");
    lines.forEach((line, index) => {
      if (!/^\s*\/\/\s*@ts-(?:ignore|expect-error)\b/.test(line)) return;
      let next = index + 1;
      while (next < lines.length && /^\s*\/\//.test(lines[next] ?? "")) next++;
      const statement = lines[next] ?? "";
      if (statement.length > 80 || !/[;{}]\s*$/.test(statement)) unsafe.push(`${path}:${next + 1}: ${statement.trim().slice(0, 60)}`);
    });
  }
  assert.deepEqual(unsafe, []);
});

// the fixture lists typescript and @types/react, not @types/react-dom: src/start/html-navigation.ts (react-dom/server)
// and src/start/client.tsx (react-dom/client) failed its typecheck. The test above stubs React, so it can't see a
// missing types package. Here every package without its own types that a written file imports has its @types
// package in the migrated package.json, so the app's own typecheck finds it.
test("an app with TypeScript and @types/react but no @types/react-dom: every untyped package the written files import has its types listed", async () => {
  const { manifest } = await import("./harness.ts");
  const out = await migrate({ ...FIXTURE, "package.json": manifest({ devDependencies: { typescript: "^5.9.3", "@types/react": "^19.2.0" } }) });
  const pkgJson = JSON.parse(out["package.json"] ?? "{}") as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
  const listed = (name: string) => Boolean(pkgJson.dependencies?.[name] ?? pkgJson.devDependencies?.[name]);
  const untyped: Record<string, string> = { react: "@types/react", "react-dom": "@types/react-dom" };
  const missing = new Set<string>();
  for (const [file, text] of Object.entries(out)) {
    if (!text || !/\.[cm]?tsx?$/.test(file) || file.endsWith(".d.ts")) continue;
    for (const [, specifier = ""] of text.matchAll(/(?:from|import)\s*\(?\s*["']([^"'./][^"']*)["']/g)) {
      const types = untyped[specifier.split("/")[0] ?? ""];
      if (types && !listed(types)) missing.add(`${file} imports ${specifier}, but ${types} isn't listed`);
    }
  }
  assert.deepEqual([...missing], []);
});
