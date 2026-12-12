// @codemod-models/mocha-10-to-vitest-3: Mocha 10 test files, with their Chai 4
// assertions and Sinon 19 stubs, to Vitest 3. Reads with
// @codemod-models/mocha-10, chai-4 and sinon-19, writes with
// @codemod-models/vitest-3. The models are created with
// { checkVersion: false }: the workflow checks versions per project, and a
// single file may stand alone.
//
// A file the migration can't move with the same meaning is left as it was,
// with a `// TODO(mocha-to-vitest): <why>` line on top, and reported. The
// rules (what moves, and each reason) are those of Dot's mocha-chai-to-vitest
// codemod; GAPS.md lists where this package differs.

import type { SgNode } from "codemod/ast-grep";
import { insertBefore, replace } from "codemod/ast-edit";
import { files } from "codemod/files";
import type { CommitChange } from "codemod/workflow";
import { mocha, type TestCall } from "@codemod-models/mocha-10";
import { chai, type Assertion } from "@codemod-models/chai-4";
import { sinon, type Double } from "@codemod-models/sinon-19";
import { vitest, type ImportName } from "@codemod-models/vitest-3";

export const MARKER = "TODO(mocha-to-vitest):";

export interface FileResult {
  changes: CommitChange[];
  /** Why the file was left for you (it got a TODO line), or null. */
  left: string | null;
  /** The file moved to Vitest. */
  migrated: boolean;
}

const NONE: FileResult = { changes: [], left: null, migrated: false };

const LEGACY = new Set(["mocha", "chai", "sinon"]);
/** The Mocha BDD names that move, and their Vitest export. */
export const VITEST_NAME: Record<string, string> = {
  describe: "describe", context: "describe", it: "it", specify: "it", before: "beforeAll", after: "afterAll", beforeEach: "beforeEach", afterEach: "afterEach",
};
const SUITES = new Set(["describe", "context"]);
const TESTS = new Set(["it", "specify"]);
/** Chain words an `expect` assertion may go through before its matcher. */
const CHAI_KEYS = new Set(["to", "be", "been", "have", "and", "which", "that", "is", "not", "deep"]);
const CALLBACKS = new Set(["arrow_function", "function_expression", "function"]);
const STUB_BEHAVIOR: Record<string, string> = { returns: "mockReturnValue", resolves: "mockResolvedValue" };

const named = (n: SgNode | null | undefined): SgNode[] => n?.children().filter((c) => c.isNamed() && c.kind() !== "comment") ?? [];
const args = (call: SgNode | null | undefined): SgNode[] => named(call?.field("arguments"));
const same = (a: SgNode | null | undefined, b: SgNode | null | undefined): boolean =>
  !!a && !!b && a.range().start.index === b.range().start.index && a.range().end.index === b.range().end.index;
const contains = (outer: SgNode, inner: SgNode): boolean => outer.range().start.index <= inner.range().start.index && inner.range().end.index <= outer.range().end.index;
const hasComments = (n: SgNode): boolean => n.kind() === "comment" || n.findAll({ rule: { kind: "comment" } }).length > 0;

/** A plain one-line quoted string's value (no escapes), else undefined. */
function simpleString(n: SgNode | null | undefined): string | undefined {
  return n?.kind() === "string" && /^(['"])[^\\\r\n]*\1$/.test(n.text()) ? n.text().slice(1, -1) : undefined;
}

/** `n(...)`: the call `n` is the callee of. */
function asCall(n: SgNode): SgNode | null {
  const p = n.parent();
  return p?.kind() === "call_expression" && same(p.field("function"), n) && !p.children().some((c) => c.kind() === "optional_chain" || c.kind() === "type_arguments") ? p : null;
}

/** `n.x`: the member expression `n` is the object of. */
function memberOf(n: SgNode): SgNode | null {
  const p = n.parent();
  return p?.kind() === "member_expression" && same(p.field("object"), n) && !p.children().some((c) => c.kind() === "optional_chain") ? p : null;
}

/** Identifier references (not import bindings), as Dot's codemod counts them. */
function references(root: SgNode): SgNode[] {
  return root
    .findAll({ rule: { any: [{ kind: "identifier" }, { kind: "shorthand_property_identifier" }, { kind: "shorthand_property_identifier_pattern" }] } })
    .filter((n) => !["import_specifier", "import_clause", "namespace_import"].includes(n.parent()?.kind() ?? ""));
}

/** Test-ish paths: under test/, tests/ or __tests__/, or named *.spec.* / *.test.*. */
export function isTestPath(path: string): boolean {
  return /(?:^|\/)(?:test|tests|__tests__)(?:\/)|(?:^|[./-])(?:spec|test)(?:\.[cm]?[jt]sx?)$/.test(path);
}

function readText(path: string): string | undefined {
  try {
    return files.exists(path) ? files.read(path) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Which runner a file's project uses, walking up from it: a package.json
 * whose test script runs jest, vitest, ava, tap or node --test is `other`,
 * one running mocha is `mocha`; else one declaring jest, vitest, ava or tap
 * is `other`, one declaring mocha is `mocha`.
 */
export function runnerOf(path: string): "mocha" | "other" | "unknown" {
  let p = path.replace(/^\.\//, "");
  if (p.startsWith("/") || p.split("/").includes("..")) return "unknown";
  for (;;) {
    const slash = p.lastIndexOf("/");
    const dir = slash < 0 ? "" : p.slice(0, slash + 1);
    try {
      const pkg = JSON.parse(readText(dir + "package.json") ?? "null");
      if (pkg) {
        const deps = { ...pkg.dependencies, ...pkg.devDependencies };
        const script = String(pkg.scripts?.test ?? "");
        if (/\b(?:jest|vitest|ava|tap)\b|node\s+--test/.test(script)) return "other";
        if (/\bmocha\b/.test(script)) return "mocha";
        if (["jest", "vitest", "ava", "tap"].some((n) => Object.hasOwn(deps, n))) return "other";
        if (Object.hasOwn(deps, "mocha")) return "mocha";
      }
    } catch {
      // no valid manifest here
    }
    if (!dir) return "unknown";
    p = dir.slice(0, -1);
  }
}

/** The first statement that isn't a hashbang or a directive: where imports and the TODO line go. */
function prefixOf(root: SgNode): SgNode | null {
  return named(root).find((n) => n.kind() !== "hash_bang_line" && !(n.kind() === "expression_statement" && simpleString(named(n)[0]) !== undefined)) ?? null;
}

/** The file with a TODO line on top (after a hashbang and directives), as a change. */
export function flag(node: SgNode, reason: string): FileResult {
  const root = node.getRoot().root();
  const source = root.text();
  const eol = source.match(/\r?\n/)?.[0] ?? "\n";
  const prefix = prefixOf(root);
  const pos = prefix ? prefix.range().start.index : source.length;
  return { changes: [replace(root, source.slice(0, pos) + `// ${MARKER} ${reason}${eol}` + source.slice(pos))], left: reason, migrated: false };
}

function pathOf(root: SgNode): string {
  return root.getRoot().relativeFilename().replace(/\\/g, "/").replace(/^\.\//, "");
}

function validRemote(mod: string, remote: string): boolean {
  return mod === "chai" ? remote === "expect" : mod === "sinon" ? remote === "sinon" || remote === "stub" : Object.hasOwn(VITEST_NAME, remote);
}

export interface MigrateFileOptions {
  /** The file's runner, when the caller knows it; `runnerOf(path)` otherwise. */
  runner?: "mocha" | "other" | "unknown";
}

/** The Vitest matcher text for a Chai `expect` chain Dot's codemod moves, or undefined. */
export function expectText(a: Assertion, local: string): { target: SgNode; text: string | undefined } | { reason: string } {
  const firstCall = a.parts.findIndex((p) => p.call);
  const keyParts = firstCall < 0 ? a.parts : a.parts.slice(0, firstCall + 1);
  const last = keyParts.at(-1);
  const keys = keyParts.slice(0, -1).map((p) => p.name);
  const terminal = last?.call ?? null;
  const target = terminal ?? last?.member ?? a.base;
  if (!last || hasComments(target) || keys.some((k) => !CHAI_KEYS.has(k)) || keys.filter((k) => k === "not").length > 1 || keys.filter((k) => k === "deep").length > 1)
    return { reason: "Review unsupported Chai chains, plug-ins, and assertion comments." };
  const k = last.name;
  const expected = terminal ? args(terminal) : [];
  const actual = a.subject!;
  const raw = actual.text();
  const rhs = expected[0]?.text();
  const not = keys.includes("not") ? ".not" : "";
  const deep = keys.includes("deep");
  const m = (method: string, value = "") => `${local}(${raw})${not}.${method}(${value})`;
  let text: string | undefined;
  if (terminal && expected.length === 1 && expected[0].kind() !== "spread_element" && rhs !== undefined) {
    const e = expected[0].kind();
    if (["equal", "equals", "eq"].includes(k) && !deep) text = ["string", "true", "false", "null"].includes(e) ? m("toBe", rhs) : `${local}((${raw}) === (${rhs}))${not}.toBe(true)`;
    else if (["equal", "equals", "eq", "eql", "eqls"].includes(k) && (deep || k === "eql" || k === "eqls") && ["object", "array"].includes(e)) text = m("toStrictEqual", rhs);
    else if (!deep && ["lengthOf", "length"].includes(k) && e === "number") text = m("toHaveLength", rhs);
    else if (!deep && ["above", "gt", "greaterThan", "below", "lt", "lessThan", "least", "gte", "most", "lte"].includes(k)) {
      const cmp = ["above", "gt", "greaterThan"].includes(k) ? ">" : ["below", "lt", "lessThan"].includes(k) ? "<" : ["least", "gte"].includes(k) ? ">=" : "<=";
      if (actual.kind() === "number" && e === "number") text = `${local}((${raw}) ${cmp} (${rhs}))${not}.toBe(true)`;
    } else if (!deep && ["throw", "throws", "Throw"].includes(k) && ["regex", "string"].includes(e)) text = m("toThrow", rhs);
    else if (!deep && k === "match" && e === "regex") text = m("toMatch", rhs);
    else if (!deep && ["include", "includes", "contain", "contains"].includes(k) && actual.kind() === "string" && e === "string") text = m("toContain", rhs);
  } else if (terminal && !deep && ["throw", "throws", "Throw"].includes(k) && expected.length === 0) {
    text = m("toThrow");
  } else if (!terminal && !deep) {
    if (["true", "false", "null"].includes(k)) text = m("toBe", k);
    if (k === "undefined") text = m("toBeUndefined");
    if (k === "ok") text = m("toBeTruthy");
    if (k === "exist" || k === "exists") text = `${local}((${raw}) != null)${not}.toBe(true)`;
  }
  return { target, text };
}

/**
 * Move one Mocha test file, with its Chai `expect` assertions and Sinon
 * stubs, to Vitest. Anything outside what moves with the same meaning leaves
 * the file as it was with a TODO line.
 */
export function migrateFile(node: SgNode, options: MigrateFileOptions = {}): FileResult {
  const root = node.getRoot().root();
  const code = root.text();
  if (code.includes(MARKER)) return NONE;
  const eol = code.match(/\r?\n/)?.[0] ?? "\n";
  const path = pathOf(root);
  const testPath = isTestPath(path);
  const runner = testPath ? (options.runner ?? runnerOf(path)) : "unknown";
  const declaredMocha = runner === "mocha";
  const top = named(root);
  let reason: string | undefined;
  const fail = (why: string): void => {
    reason ??= why;
  };

  // ── The legacy imports and requires, as Dot's codemod accepts them ──
  const statements: SgNode[] = [];
  const bindings: { local: string; from: string; remote: string }[] = [];
  let hasLegacy = false;
  let hasVitest = false;
  const register = (local: SgNode | null | undefined, from: string, remote: string | undefined) => {
    if (!local || !remote || !validRemote(from, remote)) fail("Unsupported legacy import; migrate it and its usages together.");
    else bindings.push({ local: local.text(), from, remote });
  };
  for (const n of top) {
    if (n.kind() === "import_statement") {
      const mod = simpleString(n.field("source"));
      if (mod === "vitest") hasVitest = true;
      if (!mod || !LEGACY.has(mod)) continue;
      hasLegacy = true;
      statements.push(n);
      if (hasComments(n) || /^import\s+type\b/.test(n.text())) {
        fail("Review a commented or type-only legacy import.");
        continue;
      }
      const clause = named(n).find((c) => c.kind() === "import_clause");
      if (!clause) {
        fail("Review side-effect legacy imports and setup.");
        continue;
      }
      for (const p of named(clause)) {
        if (p.kind() === "named_imports") {
          for (const s of named(p)) {
            if (/^type\s/.test(s.text())) fail("Review type-only legacy import.");
            else register(s.field("alias") ?? s.field("name"), mod, s.field("name")?.text());
          }
        } else if (mod === "sinon" && p.kind() === "identifier") register(p, mod, "sinon");
        else fail("Review namespace or default legacy import.");
      }
    }
    if (n.kind() !== "lexical_declaration" && n.kind() !== "variable_declaration") continue;
    for (const d of named(n).filter((p) => p.kind() === "variable_declarator")) {
      const value = d.field("value");
      const byProperty = value?.kind() === "member_expression" && !value.children().some((p) => p.kind() === "optional_chain");
      const v = byProperty ? value!.field("object") : value;
      if (v?.kind() !== "call_expression" || v.field("function")?.text() !== "require" || args(v).length !== 1) continue;
      const mod = simpleString(args(v)[0]);
      if (!mod || !LEGACY.has(mod)) continue;
      hasLegacy = true;
      if (!statements.some((s) => same(s, n))) statements.push(n);
      if (named(n).length !== 1 || hasComments(n) || d.field("type")) {
        fail("Review grouped, typed, or commented legacy require.");
        continue;
      }
      const name = d.field("name");
      if (byProperty && name?.kind() === "identifier") register(name, mod, value!.field("property")?.text());
      else if (byProperty) fail("Review complex require property bindings.");
      else if (name?.kind() === "identifier" && mod === "sinon") register(name, mod, "sinon");
      else if (name?.kind() === "object_pattern") {
        for (const p of named(name)) {
          if (p.kind() === "shorthand_property_identifier_pattern") register(p, mod, p.text());
          else if (p.kind() === "pair_pattern" && p.field("value")?.kind() === "identifier") register(p.field("value"), mod, p.field("key")?.text());
          else fail("Review nontrivial destructured legacy require.");
        }
      } else fail("Review namespace legacy require.");
    }
  }
  const inLegacy = (n: SgNode) => statements.some((s) => contains(s, n));

  // ── Is this a Mocha file? ──
  const probe = mocha({ checkVersion: false, globals: true });
  const apiUses = probe.findApiUses(root).filter((u) => !inLegacy(u.node));
  const candidates = apiUses.filter((u) => Object.hasOwn(VITEST_NAME, u.node.text()) && (asCall(u.node) || memberOf(u.node)));
  if (!hasLegacy && (!declaredMocha || !candidates.length || hasVitest)) return NONE;
  // Helpers that import these libraries but declare no tests stay as they are.
  if (!testPath && !candidates.length && !apiUses.some((u) => SUITES.has(u.api) && asCall(u.node))) return NONE;
  if (runner === "other") fail("Review Chai or Sinon used with a project already configured for another test runner.");
  if (hasVitest) fail("Review files that mix Vitest and legacy test APIs.");
  if (root.find({ rule: { kind: "ERROR" } })) fail("Parse errors prevent safe test migration.");
  if (/\.(?:cjs|cts)$/i.test(path)) fail("Vitest requires ESM imports; rename this test before migrating.");
  const byLocal = new Map<string, { local: string; from: string; remote: string }>();
  for (const b of bindings) {
    if (byLocal.has(b.local)) fail("Review overlapping legacy imports.");
    byLocal.set(b.local, b);
  }

  // ── Every use, in source order ──
  const mt = mocha({ checkVersion: false, globals: declaredMocha || hasLegacy });
  const ct = chai({ checkVersion: false });
  const st = sinon({ checkVersion: false });
  const calls = mt.findTestCalls(root);
  const assertions = ct.findAssertions(root);
  const doubles = st.findDoubles(root);
  type Use = { at: number; run: () => void };
  const uses: Use[] = [];
  const edits: { node: SgNode; change: CommitChange }[] = [];
  const imported = new Map<string, string>(); // local -> vitest export, in first-use order
  const importName = (remote: string, local: string) => {
    const previous = imported.get(local);
    if (previous && previous !== remote) fail("A generated test import collides with an existing binding.");
    imported.set(local, remote);
  };
  const teardowns = new Map<string, number>();
  let touched = false;
  const stubbed: Double[] = [];

  for (const u of mt.findApiUses(root)) {
    if (inLegacy(u.node) || !Object.hasOwn(VITEST_NAME, u.api)) continue;
    uses.push({ at: u.node.range().start.index, run: () => testUse(u.call === null ? null : calls[u.call], u.api, u.node.text()) });
  }
  const testUse = (call: TestCall | null, api: string, local: string) => {
    const titled = SUITES.has(api) || TESTS.has(api);
    if (!call || (call.modifiers.length && !(titled && call.modifiers.join(".") === "skip"))) {
      fail("Review nonstandard Mocha usages such as .only, .retries, or aliases.");
      return;
    }
    const av = call.args;
    if ((titled && (av.length !== 2 || !["string", "template_string", "identifier"].includes(av[0].kind()))) || (!titled && av.length !== 1)) {
      fail("Review nonstandard test or hook signatures.");
      return;
    }
    const cb = av.at(-1)!;
    if (!CALLBACKS.has(cb.kind()) || !same(cb, call.fn) || call.params.length || call.context.length) {
      fail("Review done callbacks, context/timeout, and indirect test callbacks.");
      return;
    }
    if (api === "after" || api === "afterEach") {
      const scope = call.node.parent()?.parent();
      if (!scope || !["statement_block", "program"].includes(scope.kind())) {
        fail("Review dynamically registered teardown hooks.");
        return;
      }
      const key = `${api}:${scope.range().start.index}`;
      const count = (teardowns.get(key) ?? 0) + 1;
      teardowns.set(key, count);
      if (count > 1) fail("Review teardown order: Mocha and Vitest have different default hook ordering.");
    }
    touched = true;
    importName(VITEST_NAME[api], local);
  };

  for (const u of ct.findUses(root)) {
    if (inLegacy(u.node) || u.name !== "expect") continue;
    uses.push({
      at: u.node.range().start.index,
      run: () => {
        const a = u.assertion === null ? null : assertions[u.assertion];
        if (!a || a.style !== "expect" || !same(a.base.field("function"), u.node) || args(a.base).length !== 1) {
          fail("Review aliases or custom message arguments to Chai expect.");
          return;
        }
        const out = expectText(a, u.node.text());
        if ("reason" in out) {
          fail(out.reason);
          return;
        }
        // A chained .and needs Chai's retained subject; don't rewrite half a chain.
        if (!out.text || out.target.parent()?.kind() !== "expression_statement") {
          fail("Review unsupported Chai assertion or chained matcher.");
          return;
        }
        importName("expect", u.node.text());
        edits.push({ node: out.target, change: replace(out.target, out.text) });
      },
    });
  }

  for (const u of st.findUses(root)) {
    if (inLegacy(u.node) || (u.name !== "sinon" && u.name !== "stub")) continue;
    uses.push({
      at: u.node.range().start.index,
      run: () => {
        if (u.name === "sinon" ? u.member !== "stub" : false) {
          fail("Review Sinon sandboxes, spies, matchers, and custom helpers.");
          return;
        }
        const d = u.double === null ? null : doubles[u.double];
        if (!d || d.kind !== "stub") {
          fail("Review indirect usage of Sinon stubs.");
          return;
        }
        const av = args(d.node);
        const object = av.length === 2 && av[0].kind() === "identifier" && simpleString(av[1]) !== undefined;
        if (av.length && !object) {
          fail("Review Sinon default exports, dynamic keys, and whole-object stubs.");
          return;
        }
        let mock = d.node;
        let behavior: string | undefined;
        if (memberOf(d.node)) {
          const b = d.behaviors[0];
          const bargs = b ? args(b.node) : [];
          if (!b || d.behaviors.length !== 1 || !Object.hasOwn(STUB_BEHAVIOR, b.method) || bargs.length !== 1 || bargs[0].kind() === "spread_element" || memberOf(b.node)) {
            fail("Review chained or unsupported Sinon stub behavior.");
            return;
          }
          mock = b.node;
          behavior = `${STUB_BEHAVIOR[b.method]}(${bargs[0].text()})`;
        }
        const declarator = mock.parent();
        if (hasComments(mock) || declarator?.kind() !== "variable_declarator" || !same(declarator.field("value"), mock) || declarator.field("name")?.kind() !== "identifier" || d.bindingKind !== "const") {
          fail("Review stubs not bound to a local const or containing comments.");
          return;
        }
        importName("vi", "vi");
        const base = object ? `vi.spyOn(${av[0].text()}, ${av[1].text()})` : "vi.fn()";
        edits.push({ node: mock, change: replace(mock, base + (behavior ? `.${behavior}` : object ? ".mockImplementation(() => undefined)" : "")) });
        stubbed.push(d);
      },
    });
  }

  uses.sort((a, b) => a.at - b.at);
  for (const u of uses) u.run();
  if (!hasLegacy && !touched && !candidates.length) return NONE;

  // ── What else keeps the file on Mocha ──
  const refs = references(root);
  // Mixed runners and non-BDD interfaces (TDD names, x-prefixed skips) must be migrated explicitly.
  if (refs.some((n) => /^(suite|suiteSetup|suiteTeardown|setup|teardown|run|xdescribe|xit|describeIf|jest)$/.test(n.text()) && (asCall(n) || memberOf(n)) && (n.text() === "jest" || asCall(n)?.parent()?.parent()?.kind() === "program")))
    fail("Review alternate test interfaces or a mixed runner.");
  if (mt.findApiUses(root).some((u) => /^x(describe|context|it|specify)$/.test(u.api))) fail("Review alternate test interfaces or a mixed runner.");
  if (root.findAll({ rule: { kind: "import_statement" } }).some((n) => ["node:test", "@jest/globals", "bun:test"].includes(simpleString(n.field("source")) ?? "")))
    fail("Review mixed test runners.");
  for (const c of root.findAll({ rule: { kind: "call_expression" } })) {
    const fn = c.field("function");
    if (fn?.text() !== "require" && fn?.kind() !== "import") continue;
    const mod = simpleString(args(c)[0]) ?? "";
    if ((LEGACY.has(mod) || /^(mocha|chai|sinon)\//.test(mod)) && !inLegacy(c)) fail("Review non-top-level, dynamic, or deep legacy imports.");
  }

  for (const d of stubbed) {
    const name = d.binding!.text();
    if (refs.some((n) => n.kind() !== "identifier" && n.text() === name)) fail("Review Sinon call history, escaping stubs, shadowing, and restore/reset behavior.");
    for (const use of st.usesOf(d, root)) {
      if (use.category === "call" && use.method === null) continue;
      if (d.target && use.method === "restore" && use.call && !args(use.call).length && use.call.parent()?.kind() === "expression_statement") {
        const prop = use.node.parent()!.field("property")!;
        edits.push({ node: prop, change: replace(prop, "mockRestore") });
        continue;
      }
      fail("Review Sinon call history, escaping stubs, shadowing, and restore/reset behavior.");
    }
  }

  // CommonJS: other requires keep working through createRequire.
  const legacyRequire = statements.some((n) => n.kind() !== "import_statement");
  const bridge = refs.some((n) => n.text() === "require" && !inLegacy(n));
  if (bridge && refs.some((n) => n.text() === "require" && !asCall(n))) fail("Review dynamic require access and CommonJS bindings.");
  if ((bridge || legacyRequire) && refs.some((n) => ["__dirname", "__filename", "module", "exports"].includes(n.text())))
    fail("Review CommonJS file globals or exports before changing its module format.");
  if (bridge && refs.some((n) => n.text() === "createVitestRequire")) fail("Resolve the import name collision on createVitestRequire.");
  for (const local of imported.keys()) {
    if (byLocal.has(local)) continue;
    if (root.findAll({ rule: { kind: "identifier", regex: `^${local}$` } }).some((n) => ["import_specifier", "import_clause", "namespace_import"].includes(n.parent()?.kind() ?? "")))
      fail("Resolve an existing import name collision.");
    if (local === "vi" && refs.some((n) => n.text() === "vi")) fail("Resolve an existing vi binding.");
  }
  const ordered = edits.map((e) => e.node.range()).sort((a, b) => a.start.index - b.start.index);
  if (ordered.some((r, i) => i > 0 && r.start.index < ordered[i - 1].end.index)) fail("Review overlapping nested migrations.");

  if (reason) return flag(root, reason);
  if (!imported.size) return NONE;

  // ── The vitest import, where the first legacy import was or before the first statement ──
  const vt = vitest({ checkVersion: false, globals: true });
  const names: ImportName[] = [...imported].map(([local, remote]) => (local === remote ? remote : { name: remote, as: local }));
  const bridgeText = `import { createRequire as createVitestRequire } from "node:module";${eol}const require = createVitestRequire(import.meta.url);`;
  const prefix = prefixOf(root);
  const first = statements.find((s) => same(s, prefix));
  const changes = edits.map((e) => e.change);
  if (first) changes.push(replace(first, vt.importText(names) + (bridge ? eol + bridgeText : "")));
  else if (bridge && prefix) changes.push(insertBefore(prefix, vt.importText(names) + eol + bridgeText));
  else changes.push(...vt.ensureImports(root, names));
  for (const s of statements) if (!same(s, first)) changes.push(replace(s, ""));
  return { changes, left: null, migrated: true };
}
