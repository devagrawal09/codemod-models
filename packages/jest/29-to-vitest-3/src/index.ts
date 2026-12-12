// @codemod-models/jest-29-to-vitest-3: Jest 29 test files and configs to Vitest 3.
// Reads with @codemod-models/jest-29 and writes with @codemod-models/vitest-3,
// which is created with { checkVersion: false, globals: true } because the
// project's package.json still declares Jest while the code moves.
//
// A file the migration can't move with the same meaning is left as it was,
// with a `// TODO(jest-to-vitest): <why>` line on top, and reported.

import { parse, type Edit, type SgNode } from "codemod/ast-grep";
import { replace } from "codemod/ast-edit";
import { deleteFile, files } from "codemod/files";
import type { CommitChange } from "codemod/workflow";
import { jest, type JestUse, type ModuleMock, type TestCall, type TimerCall } from "@codemod-models/jest-29";
import { vitest } from "@codemod-models/vitest-3";
import { convertOptions } from "./config.ts";

export { convertOptions };

export const MARKER = "TODO(jest-to-vitest):";

export interface FileResult {
  changes: CommitChange[];
  /** Why the file was left for you (it got a TODO line), or null. */
  left: string | null;
  /** The file moved to Vitest. */
  migrated: boolean;
}

const NONE: FileResult = { changes: [], left: null, migrated: false };

/** `@jest/globals` exports a test file may import and keep under Vitest. */
const KEPT_APIS = new Set(["describe", "it", "test", "expect", "beforeAll", "afterAll", "beforeEach", "afterEach"]);
/** `jest.*` methods with the same meaning on `vi`. */
const SAME_ON_VI = new Set([
  "fn", "spyOn", "mocked", "clearAllMocks", "useFakeTimers", "useRealTimers", "advanceTimersByTime", "advanceTimersByTimeAsync",
  "advanceTimersToNextTimer", "advanceTimersToNextTimerAsync", "runAllTimers", "runAllTimersAsync", "runOnlyPendingTimers", "runOnlyPendingTimersAsync",
  "clearAllTimers", "getTimerCount", "setSystemTime", "getRealSystemTime",
]);
const TIMER_OPTIONS = new Set(["advanceTimers", "now", "timerLimit", "doNotFake"]);
const COMMONJS = new Set(["module", "exports", "require", "__dirname", "__filename"]);
const JEST_CONFIGS = ["jest.config.js", "jest.config.cjs", "jest.config.mjs", "jest.config.ts", "jest.config.cts", "jest.config.mts", "jest.config.json"];

/** Test-ish paths: under tests/, test/, __tests__/ or __mocks__/, or named *.test.* / *.spec.*. */
export function isTestPath(path: string): boolean {
  return /(?:^|\/)(?:tests?|__tests__|__mocks__)(?:\/)|\.(?:test|spec)\.[cm]?[jt]sx?$/.test(path);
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
 * whose test script runs vitest, mocha, ava, tap or node --test is `other`;
 * one declaring or scripting jest, or with a "jest" key, is `jest`; one
 * declaring another runner is `other`; a jest.config.* makes `jest`.
 */
export function runnerOf(path: string): "jest" | "other" | "unknown" {
  if (path.startsWith("/") || path.split("/").includes("..")) return "unknown";
  let base = path.slice(0, path.lastIndexOf("/") + 1);
  for (;;) {
    try {
      const raw = JSON.parse(readText(base + "package.json") ?? "null");
      if (raw) {
        const deps = { ...raw.dependencies, ...raw.devDependencies };
        const scripts = Object.values(raw.scripts ?? {}).join(" ");
        if (/\b(?:vitest|mocha|ava|tap)\b|node\s+--test/.test(String(raw.scripts?.test ?? ""))) return "other";
        if (Object.hasOwn(deps, "jest") || /\bjest\b/.test(scripts) || raw.jest) return "jest";
        if (["vitest", "mocha", "ava", "tap"].some((x) => Object.hasOwn(deps, x))) return "other";
      }
    } catch {
      // no valid manifest in this directory
    }
    if (JEST_CONFIGS.some((name) => readText(base + name) !== undefined)) return "jest";
    if (!base) return "unknown";
    base = base.slice(0, -1);
    base = base.slice(0, base.lastIndexOf("/") + 1);
  }
}

/** The file with a TODO line on top (after a hashbang), as a change. */
export function flag(root: SgNode, reason: string): FileResult {
  const file = root.getRoot().root();
  const source = file.text();
  const pos = source.startsWith("#!") ? (source.indexOf("\n") < 0 ? source.length : source.indexOf("\n") + 1) : source.charCodeAt(0) === 0xfeff ? 1 : 0;
  const eol = source.includes("\r\n") ? "\r\n" : "\n";
  const text = source.slice(0, pos) + (pos === source.length && source.startsWith("#!") ? eol : "") + "// " + MARKER + " " + reason + eol + source.slice(pos);
  return { changes: [replace(file, text)], left: reason, migrated: false };
}

function pathOf(root: SgNode): string {
  return root.getRoot().relativeFilename().replace(/\\/g, "/").replace(/^\.\//, "");
}

function hasErrors(root: SgNode): boolean {
  return root.findAll({ rule: { kind: "ERROR" } }).length > 0;
}

function same(a: SgNode | null | undefined, b: SgNode | null | undefined): boolean {
  return !!a && !!b && a.range().start.index === b.range().start.index && a.range().end.index === b.range().end.index;
}

function reviewReason(source: string): string | null {
  return source.match(/^(?:\uFEFF)?(?:#![^\r\n]*\r?\n)?\/\/ TODO\(jest-to-vitest\): (.+)/)?.[1] ?? null;
}

function named(node: SgNode | null | undefined): SgNode[] {
  return node?.children().filter((c) => c.isNamed() && c.kind() !== "comment") ?? [];
}

function mayUseDone(call: TestCall): boolean {
  if (call.kind === "suite" || call.skipped) return false;
  if (!call.fn) {
    // A non-inline callback could take done as well; don't assume its arity.
    return !!named(call.node.field("arguments"))[call.kind === "hook" ? 0 : 1];
  }
  // Jest uses function.length: defaults and rest parameters don't count.
  const params = named(call.fn.field("parameters"));
  const end = params.findIndex((p) => ["assignment_pattern", "rest_pattern"].includes(p.kind()) ||
    !!p.field("value") || p.field("pattern")?.kind() === "rest_pattern");
  const arity = call.fn.field("parameter") ? 1 : end < 0 ? params.length : end;
  if (!arity) return false;
  if (!call.each) return true;
  const table = call.tableNodes[0];
  if (table?.kind() === "template_string") return arity > 1;
  if (table?.kind() !== "array") return true; // Can't infer the row arity.
  return named(table).some((row) => row.kind() === "spread_element" || arity > (row.kind() === "array" ? named(row).length : 1));
}

export interface MigrateFileOptions {
  /** The file's runner, when the caller knows it; `runnerOf(path)` otherwise. */
  runner?: "jest" | "other" | "unknown";
}

/**
 * Move one Jest test file to Vitest: `@jest/globals` imports to `vitest`,
 * `jest.*` to `vi.*` where the meaning is the same, `jest.mock` factories
 * that hoist the same way, modern fake-timer options. Anything else leaves
 * the file as it was with a TODO line.
 */
export function migrateFile(node: SgNode, options: MigrateFileOptions = {}): FileResult {
  const root = node.getRoot().root();
  const source = root.text();
  const left = reviewReason(source);
  if (left) return { ...NONE, left };
  const path = pathOf(root);
  const name = path.split("/").at(-1) ?? "";

  const jt = jest({ checkVersion: false });
  const vt = vitest({ checkVersion: false, globals: true });
  const imports = jt.findImports(root);
  const opaque = jt.findOpaqueBindings(root);
  const legacy = [...new Set([...imports.map((i) => i.statementNode), ...opaque.filter((o) => o.kind === "namespace" || o.kind === "default").map((o) => o.node)].map((n) => n.range().start.index))];
  const requireJest = opaque.some((o) => o.kind === "require" || o.kind === "dynamic-import");
  const uses = jt.findJestUses(root);
  const top = named(root);
  const statements = top.filter((n) => ["export_statement", "import_statement"].includes(n.kind()) && n.field("source")?.text().slice(1, -1) === "@jest/globals");
  const hasJestModule = !!(legacy.length || requireJest || statements.length);
  const runner = options.runner ?? runnerOf(path);
  if (runner === "other") return hasJestModule ? flag(root, "Review Jest imports in a project declaring another test runner.") : NONE;
  if (!hasJestModule && runner !== "jest") return NONE;
  if (requireJest) return flag(root, "Migrate dynamic/CommonJS @jest/globals imports manually.");
  if (statements.some((n) => n.kind() === "export_statement")) return flag(root, "Migrate @jest/globals re-exports manually.");
  if (statements.length !== legacy.length) return flag(root, "Review @jest/globals imports without named bindings.");
  const calls = jt.findTestCalls(root);
  if (!hasJestModule && !uses.length && !calls.length && !isTestPath(path)) return NONE;
  if (/\.(?:cjs|cts)$/.test(name) && uses.length) return flag(root, "Rename explicit CommonJS tests and review their module dependencies.");
  const otherRunner = top.some((n) => n.kind() === "import_statement" && ["vitest", "node:test"].includes(n.field("source")?.text().slice(1, -1) ?? ""));
  if (otherRunner && !hasJestModule && !uses.length) return NONE;
  if (legacy.length > 1 || otherRunner) return flag(root, "Review mixed runner imports and conflicting Jest globals.");
  if (hasErrors(root)) return flag(root, "Fix parsing errors before migrating.");
  if (calls.some(mayUseDone)) return flag(root, "Replace Jest done callbacks with promises before migrating.");
  if (/\bmock(?:Reset|Restore)\b/.test(source) && root.findAll({ rule: { kind: "call_expression" } }).some((c) => {
    const fn = c.field("function");
    return /^(?:mockReset|mockRestore)$/.test(fn?.field("property")?.text() ?? fn?.field("index")?.text().slice(1, -1) ?? "");
  })) return flag(root, "Review mockReset/mockRestore: Vitest 3 resets mocks to their original implementation.");
  if (source.includes("[MockFunction]") && jt.findAssertions(root).some((a) => a.snapshot && a.args.some((arg) => arg.text().includes("[MockFunction]"))))
    return flag(root, "Review inline snapshots of mocks: Vitest 3 prints unnamed mock functions differently.");

  const edits: CommitChange[] = [];
  const statement = imports[0]?.statementNode ?? opaque.find((o) => o.kind === "namespace" || o.kind === "default")?.node ?? null;
  if (statement) {
    const clause = statement.children().find((c) => c.kind() === "import_clause");
    const parts = clause?.children().filter((c) => c.isNamed()) ?? [];
    const group = parts.find((c) => c.kind() === "named_imports");
    if (!group || parts.length !== 1 || statement.findAll({ rule: { kind: "comment" } }).length || statement.children().some((c) => c.kind() === "type"))
      return flag(root, "Review non-named or commented @jest/globals imports.");
  }
  const lexemes = new Set(root.findAll({ rule: { any: [{ kind: "identifier" }, { kind: "property_identifier" }, { kind: "shorthand_property_identifier" }, { kind: "shorthand_property_identifier_pattern" }, { kind: "type_identifier" }] } }).map((n) => n.text()));
  let importedJest = false;
  for (const imp of imports) {
    if (imp.name === "jest") {
      if (importedJest || imp.typeOnly) return flag(root, "Review duplicate or type-only Jest namespace.");
      importedJest = true;
      // Vitest hoists vi.mock only through its own direct binding.
      if (imp.local !== "jest") return flag(root, "Normalize aliased Jest globals before reviewing mock hoisting.");
      edits.push(replace(imp.specifierNode.field("name")!, "vi"));
    } else if (!KEPT_APIS.has(imp.name) || imp.typeOnly) return flag(root, "Unsupported @jest/globals import; review custom or type-only API.");
  }
  if (statement) {
    edits.push(replace(statement.field("source")!, '"vitest"'));
    if (importedJest && lexemes.has("vi")) return flag(root, "A local vi identifier would collide with the Vitest import.");
  }

  if (uses.length && !importedJest && lexemes.has("vi")) return flag(root, "A local vi identifier would collide with the Vitest import.");
  if (uses.length && root.findAll({ rule: { kind: "identifier" } }).some((n) => COMMONJS.has(n.text())))
    return flag(root, "Review CommonJS require(), exports, or file globals before introducing Vitest imports.");

  const mocks = jt.findModuleMocks(root);
  const timers = jt.findTimerCalls(root);
  for (const use of uses) {
    if (!use.call || use.inType) return flag(root, "Review Jest namespace types, aliasing, or shadowed bindings.");
    if (use.method === "mock" || use.method === "unmock") {
      const reason = mockReason(root, use, mocks.find((m) => same(m.node, use.call))!, uses, top, jt.projectOf(root).dir);
      if (reason) return flag(root, reason);
    } else if (use.method === "restoreAllMocks") {
      return flag(root, "Review restoreAllMocks: Vitest 3 also resets standalone mocks.");
    } else if (!SAME_ON_VI.has(use.method ?? "")) return flag(root, "Review unsupported Jest API " + use.method + ".");
    if (use.method === "useFakeTimers") {
      const result = timerEdit(timers.find((t) => same(t.node, use.call))!, vt);
      if (result.why) return flag(root, result.why);
      if (root.find({ rule: { any: [
        { any: [{ kind: "identifier" }, { kind: "property_identifier" }], regex: "^(nextTick|queueMicrotask)$" },
        { kind: "string", regex: "^['\"](nextTick|queueMicrotask)['\"]$" },
      ] } }))
        return flag(root, "Review fake timers with nextTick or queueMicrotask: Vitest 3 does not fake them by default.");
      if (result.edit) edits.push(result.edit);
    }
    edits.push(replace(use.node, "vi"));
  }
  if (!uses.length && !legacy.length) return NONE;
  if (uses.length && !importedJest) {
    if (statement) {
      const group = statement.find({ rule: { kind: "named_imports" } })!;
      if (!group.children().some((c) => c.kind() === "import_specifier")) return flag(root, "Review empty Jest globals import.");
      edits.push(...vt.ensureImports(root, ["vi"], { into: statement }));
    } else {
      for (const insertion of vt.ensureImports(root, ["vi"])) {
        // A setup file can start with `jest.spyOn(...)`. Codemod 2.2.1
        // rejects an insertion and a replacement at the same byte offset.
        if ("startPos" in insertion && insertion.startPos === insertion.endPos) {
          const i = edits.findIndex((edit) => "startPos" in edit && edit.startPos === insertion.startPos);
          const rewrite = edits[i];
          if (rewrite && "startPos" in rewrite) {
            edits[i] = { ...rewrite, insertedText: insertion.insertedText + rewrite.insertedText };
            continue;
          }
        }
        edits.push(insertion);
      }
    }
  }
  return { changes: edits, left: null, migrated: true };
}

function mockReason(root: SgNode, use: JestUse, mock: ModuleMock, uses: JestUse[], top: SgNode[], dir: string): string | undefined {
  if (!mock.topLevel) return "Nested or conditional Jest module mocks must be reviewed for Vitest hoisting.";
  const args = use.args;
  const id = mock.module;
  if (!id || !id.startsWith(".") || args.length > (use.method === "mock" ? 2 : 1)) return "Only simple relative ESM module mocks are migrated automatically.";
  const subjects = top.filter((n) => n.kind() === "import_statement" && n.field("source")?.text().slice(1, -1) === id);
  const calls = root.findAll({ rule: { kind: "call_expression" } });
  if (!subjects.length || calls.some((n) => n.field("function")?.text() === "require" || (n.field("function")?.kind() === "import" && n.field("arguments")?.children().find((c) => c.isNamed())?.text().slice(1, -1) === id)))
    return "Vitest cannot mock CommonJS require() calls; review non-static module consumers.";
  if (use.method === "unmock") return "Review how unmock interacts with Vitest’s hoisted imports.";
  if (args.length === 1) return "Review module automocking and resolution of manual __mocks__.";
  const fn = mock.factory;
  if (!fn || !["arrow_function", "function_expression"].includes(fn.kind()) || fn.field("parameter") || fn.field("parameters")?.children().some((c) => c.isNamed() && c.kind() !== "comment"))
    return "Review factory signature and Vitest hoisting.";
  if (!mock.returned) return "Vitest mock factories must return an explicit export object; check the default export.";
  if (!mock.exports) return "Review spread, computed, duplicate, or shorthand mock factory exports.";
  const exported = new Set(mock.exports.map((e) => e.name));
  for (const e of mock.exports) {
    if (e.staticValue !== undefined) continue;
    // An inline empty jest.fn() doesn't depend on import order; anything else may.
    const fnUse = uses.find((u) => same(u.call, e.value));
    if (!fnUse || fnUse.method !== "fn" || fnUse.args.length || fnUse.node.text() !== use.node.text())
      return "Mock factory closes over external bindings or calls code; review vi.hoisted/importOriginal.";
  }
  for (const subject of subjects) {
    const clause = subject.children().find((c) => c.kind() === "import_clause");
    for (const part of clause?.children().filter((c) => c.isNamed()) ?? []) {
      if (part.kind() === "identifier" && (!exported.has("default") || !mock.esModule)) return "Default-imported factory needs an explicit Vitest export and Jest ESM intent.";
      if (part.kind() === "namespace_import") return "Review namespace module factory shape.";
      if (part.kind() === "named_imports" && part.children().filter((c) => c.kind() === "import_specifier").some((s) => !exported.has(s.field("name")?.text() ?? "")))
        return "Factory does not supply all named imports.";
    }
  }
  const omitted = otherMockConsumer(pathOf(root), dir, id, exported);
  if (omitted) return `Review mock factory exports used by ${omitted}.`;
  return undefined;
}

// Match relative specifiers across files (including extensionless and TS/JS
// pairs). An index import is treated as potentially referring to its directory.
function moduleStem(path: string, id: string): string {
  const parts = path.split("/").slice(0, -1);
  for (const piece of id.split("/")) {
    if (piece === "..") parts.pop();
    else if (piece && piece !== ".") parts.push(piece);
  }
  return parts.join("/").replace(/\.[cm]?[jt]sx?$/, "").replace(/\/index$/, "");
}

function otherMockConsumer(path: string, dir: string, id: string, exported: ReadonlySet<string>): string | undefined {
  const stem = moduleStem(path, id);
  const leaf = stem.split("/").at(-1) ?? stem;
  for (const file of files.list(`${dir === "." ? "" : dir + "/"}**/*.{js,jsx,mjs,cjs,ts,mts,cts,tsx}`)) {
    if (file === path || /(?:^|\/)(?:node_modules|dist|build|vendor)\//.test(file)) continue;
    const text = files.read(file);
    if (leaf && !text.includes(leaf) && !/(['"])(?:\.{1,2}\/)*\.{0,2}(?:\/index)?\1/.test(text)) continue;
    const root = parse({ path: file, text }, { language: /\.[cm]?ts$/.test(file) ? "typescript" : "tsx" }).root();
    for (const statement of named(root)) {
      if (!["import_statement", "export_statement"].includes(statement.kind()) || statement.children().some((n) => n.kind() === "type")) continue;
      const source = statement.field("source")?.text().slice(1, -1);
      if (!source?.startsWith(".") || moduleStem(file, source) !== stem) continue;
      if (statement.kind() === "export_statement") return file; // Re-exports may introduce more consumers.
      const clause = named(statement).find((n) => n.kind() === "import_clause");
      if (named(clause).some((part) =>
        part.kind() === "namespace_import" || (part.kind() === "identifier" && !exported.has("default")) ||
        named(part).some((spec) => spec.kind() === "import_specifier" && !spec.children().some((n) => n.kind() === "type") && !exported.has(spec.field("name")?.text() ?? ""))
      )) return file;
    }
  }
}

function timerEdit(call: TimerCall, vt: ReturnType<typeof vitest>): { why?: string; edit?: Edit } {
  if (call.mode === "legacy" && !call.optionsNode) return { why: "Review legacy fake timers enabled by the Jest config." };
  if (!call.optionsNode) return call.node.field("arguments")?.children().some((c) => c.isNamed()) ? { why: "Only modern fake timers with static supported options are migrated." } : {};
  const args = call.node.field("arguments")!.children().filter((c) => c.isNamed() && c.kind() !== "comment");
  if (args.length !== 1 || call.optionsNode.kind() !== "object") return { why: "Only modern fake timers with static supported options are migrated." };
  if (!call.entries || call.mode === "legacy") return { why: "Review legacy, shared, or unsupported fake-timer options." };
  const ops: Record<string, string> = {};
  let changed = false;
  for (const { key, value } of call.entries) {
    if (!TIMER_OPTIONS.has(key)) return { why: "Review legacy, shared, or unsupported fake-timer options." };
    if (key === "advanceTimers") {
      if (value.kind() === "true" || value.kind() === "false") ops.shouldAdvanceTime = value.text();
      else if (value.kind() === "number" && Number(value.text()) > 0) {
        ops.shouldAdvanceTime = "true";
        ops.advanceTimeDelta = value.text();
      } else return { why: "Review nonliteral timer advancement." };
      changed = true;
    } else if (key === "timerLimit") {
      if (value.kind() !== "number" || Number(value.text()) <= 0) return { why: "Review fake-timer loop limit." };
      ops.loopLimit = value.text();
      changed = true;
    } else if (key === "doNotFake") {
      return { why: "Translate Jest doNotFake into an explicit Vitest toFake allowlist manually." };
    } else {
      if (value.kind() !== "number" && value.kind() !== "string") return { why: "Review nonliteral fake time." };
      ops[key] = value.text();
    }
  }
  if (changed && call.commented) return { why: "Review commented fake-timer options." };
  if (changed) return { edit: replace(call.optionsNode, vt.fakeTimersOptionsText(ops)) };
  return {};
}

export interface ConfigResult extends FileResult {
  /** The Vitest `test` options written, when the config moved. */
  test: Record<string, unknown> | null;
  /** The new config file. */
  to: string | null;
}

/**
 * Move a static jest.config.{js,ts,...} to vitest.config.mjs in the same
 * directory, its comments kept on top. A config the migration can't move
 * (dynamic, unsupported options, a Vitest or Vite config already there)
 * gets a TODO line. JSON configs and package.json "jest" are reported only.
 */
export function migrateConfig(node: SgNode): ConfigResult {
  const root = node.getRoot().root();
  const path = pathOf(root);
  const none = { ...NONE, test: null, to: null };
  const left = reviewReason(root.text());
  if (left) return { ...none, left };
  const name = path.split("/").at(-1) ?? "";
  const dir = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : ".";
  if (name.endsWith(".json")) return { ...none, left: "Convert JSON Jest config manually." };
  const jt = jest({ checkVersion: false });
  const vt = vitest({ checkVersion: false });
  const flagged = (reason: string): ConfigResult => ({ ...flag(root, reason), test: null, to: null });
  if (vt.configFileIn(dir)) return flagged("Existing Vitest/Vite config was not overwritten; merge Jest options manually.");
  if (jt.configFilesIn(dir).length > 1) return flagged("Multiple adjacent Jest config files require review.");
  try {
    const pkg = jt.readConfig(dir === "." ? "package.json" : `${dir}/package.json`);
    if (pkg.values) throw new Error("package.json also has a Jest config.");
    const config = jt.readConfig(path);
    if (!config.objectNode || !config.standalone || config.hasErrors) throw new Error("Only static object Jest configs are migrated.");
    if (!config.values) throw new Error("Non-static config values, computed keys, or spreads require review.");
    const test = convertOptions(config.values);
    const created = vt.createConfig(dir, test, { header: config.comments });
    const to = (dir === "." ? "" : `${dir}/`) + "vitest.config.mjs";
    return { changes: [deleteFile(path), ...created], left: null, migrated: true, test, to };
  } catch (e) {
    return flagged(e instanceof Error ? e.message : "Review the Jest configuration.");
  }
}
