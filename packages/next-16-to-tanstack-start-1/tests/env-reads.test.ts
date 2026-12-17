// How the migration's own files (every stand-in, and the vite.config.ts, src/server.ts, src/router.tsx and
// src/start files it generates) read process.env. Vite's define, the build's and vite dev's, replaces only
// `process.env.X`: a read as `process.env["X"]`, a destructuring or an alias of process.env goes to the real
// environment at runtime instead (62a72748 did that to satisfy a strict tsconfig, and vite dev lost its public
// directory and the first dev call of a nested action). app.config.ts is the app's own next.config, not ours.
// A key computed at runtime and listing the environment are fine: there's no name there for define to replace.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAst } from "rolldown/parseAst";

import { STAND_IN_FILES } from "../stand-ins.generated.ts";
import { migrate } from "./harness.ts";

/**
 * Every variable our files read, and where its value comes from. `define`: our own define (vite.config or a
 * stand-in's plugin) inlines it; `framework`: Vite or Start define it; `runtime`: the server's environment
 * (Next.js reads them at runtime too; NEXT_RUNTIME and TURBOPACK are set at start, for the app to read);
 * `ours at runtime`: a plugin sets it in the dev server's process.
 */
const SOURCES: Record<string, "define" | "framework" | "runtime" | "ours at runtime"> = {
  NEXT_TO_START_KEEP_TRAILING_SLASH: "define",
  NEXT_TO_START_DEV_PUBLIC_DIR: "define",
  NODE_ENV: "framework",
  TSS_SERVER_FN_BASE: "framework",
  NEXT_TO_START_SERVER_FUNCTION_PAGES: "ours at runtime",
  NEXT_MANUAL_SIG_HANDLE: "runtime",
  SERVER_SHUTDOWN_TIMEOUT: "runtime",
  NEXT_RUNTIME: "runtime",
  TURBOPACK: "runtime",
};

type Node = { type: string; [key: string]: unknown };
const isProcessEnv = (node: Node) =>
  node.type === "MemberExpression" && !node.computed &&
  (node.object as Node).type === "Identifier" && (node.object as { name: string }).name === "process" &&
  (node.property as { name?: string }).name === "env";

/** Each use of process.env in a file: a dot read or write of a name, or how else it is used. */
function envUses(file: string, text: string) {
  const program = parseAst(text, { lang: /\.tsx$/.test(file) ? "tsx" : /\.mjs$/.test(file) ? "js" : "ts" } as never) as unknown as Node;
  const uses: { name?: string; write?: boolean; other?: string }[] = [];
  const visit = (node: unknown, parent: Node | null, grandparent: Node | null) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const child of node) visit(child, parent, grandparent);
      return;
    }
    const n = node as Node;
    if (typeof n.type === "string" && isProcessEnv(n)) {
      const line = text.slice(0, n.start as number).split("\n").length;
      if (parent?.type === "MemberExpression" && parent.object === n && !parent.computed) {
        const write = (grandparent?.type === "AssignmentExpression" && grandparent.left === parent);
        uses.push({ name: (parent.property as { name: string }).name, write });
      } else if (parent?.type === "BinaryExpression" && parent.operator === "in" && parent.right === n) {
        // `"X" in process.env`: a test of the environment itself, which define leaves alone.
      } else if (parent?.type === "MemberExpression" && parent.object === n && parent.computed && !/^(Literal|StringLiteral|TemplateLiteral)$/.test((parent.property as Node).type)) {
        // process.env[key] with a key computed at runtime (load-env copying the .env files): no name to define.
      } else if (parent?.type === "CallExpression" && (parent.arguments as unknown[])[0] === n &&
        /^Object\.(assign|entries|keys)$/.test(text.slice((parent.callee as Node).start as number, (parent.callee as Node).end as number))) {
        // Object.assign(process.env, {...}) writes; Object.entries/keys(process.env) list what is set (vite.config's NEXT_PUBLIC_ variables).
      } else uses.push({ other: `${file}:${line}: ${text.slice((parent?.start as number) ?? 0, (parent?.end as number) ?? 0).slice(0, 80)}` });
      return;
    }
    for (const [key, value] of Object.entries(n)) if (key !== "type" && value && typeof value === "object") visit(value, n, parent);
  };
  visit(program, null, null);
  return uses;
}

/** Names our files define as `process.env.X`: the keys of a `define` object, as written. */
function definedNames(text: string): string[] {
  return [...text.matchAll(/["']process\.env\.([A-Z_][A-Z0-9_]*)["']\s*:/g)].map((m) => m[1] as string);
}

test("our files read process.env only as process.env.X, and each variable has its source: what we define is read, what we read is defined or set", async () => {
  const out = await migrate({
    "next.config.ts": `export default { basePath: "/docs" };\n`,
    "proxy.ts": `import { NextResponse } from "next/server";\nexport function proxy() {\n  return NextResponse.next();\n}\n`,
    "public/a.txt": "a\n",
  });
  const ours: Record<string, string> = {};
  for (const [path, text] of Object.entries(STAND_IN_FILES)) if (/\.(tsx?|mjs)$/.test(path)) ours[`src/start/${path}`] = text;
  for (const [path, text] of Object.entries(out))
    if (typeof text === "string" && /\.(tsx?|mjs)$/.test(path) && (path === "vite.config.ts" || path === "src/server.ts" || path === "src/router.tsx" || path.startsWith("src/start/"))) ours[path] = text;
  assert.ok(ours["vite.config.ts"] && ours["src/router.tsx"] && ours["src/server.ts"], "the fixture writes vite.config.ts, src/router.tsx and src/server.ts");

  const reads = new Set<string>();
  const writes = new Set<string>();
  const other: string[] = [];
  const defined = new Set<string>();
  for (const [path, text] of Object.entries(ours)) {
    if (path.endsWith(".d.ts")) continue;
    for (const use of envUses(path, text)) {
      if (use.other) other.push(use.other);
      else if (use.write) writes.add(use.name as string);
      else reads.add(use.name as string);
    }
    for (const name of definedNames(text)) defined.add(name);
  }
  assert.deepEqual(other, [], "process.env read with brackets, destructured or aliased: define can't replace those");
  const sorted = (items: Iterable<string>) => [...items].sort();
  assert.deepEqual(sorted(new Set([...reads, ...writes])), sorted(Object.keys(SOURCES)), "every variable read or set has a source in SOURCES (and SOURCES lists only those)");
  assert.deepEqual(sorted(defined), sorted(Object.entries(SOURCES).filter(([, source]) => source === "define").map(([name]) => name)), "what we define is what SOURCES says we define");
  assert.ok(writes.has("NEXT_TO_START_SERVER_FUNCTION_PAGES"), "the dev server sets the dev map's path");
  // Each is declared, so `process.env.X` typechecks under noPropertyAccessFromIndexSignature.
  const declarations = STAND_IN_FILES["vite-env.d.ts"] ?? "";
  for (const name of Object.keys(SOURCES)) assert.match(declarations, new RegExp(`\\b${name}\\??:`), `${name} declared in vite-env.d.ts`);
});

test("the env-reads check sees literal brackets, destructuring and aliases, and leaves `in`, Object.assign/entries, runtime keys and comments alone", () => {
  const uses = envUses("x.ts", `// process.env["A"]
const a = process.env.A;
process.env.B = "1";
const c = process.env["C"];
const { D } = process.env;
const env = process.env;
if (!("E" in process.env)) Object.assign(process.env, { E: "1" });
for (const [key, value] of Object.entries(process.env)) process.env[key] ??= value;
const f = process.env[\`F\`];
`);
  assert.deepEqual(uses.filter((u) => u.name).map((u) => `${u.name}${u.write ? " (write)" : ""}`), ["A", "B (write)"]);
  assert.equal(uses.filter((u) => u.other).length, 4);
});
