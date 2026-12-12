// @codemod-models/vitest-3: Vitest 3 for jssg codemods.

import type { SgNode } from "codemod/ast-grep";
import type { CommitChange } from "codemod/workflow";
import { fileOf } from "./ast.ts";
import { exportOf, findImportsIn, findOpaqueBindingsIn, GLOBALS, type Import, type OpaqueBinding } from "./bindings.ts";
import { CONFIG_NAMES, configFileIn, readConfig, type ConfigOption, type VitestConfig } from "./config.ts";
import {
  configFileText,
  createConfig,
  ensureImportsIn,
  fakeTimersOptionsText,
  FAKE_TIMER_OPTIONS,
  importText,
  mockCallText,
  setTestOptionIn,
  type ConfigFileOptions,
  type EnsureImportsOptions,
  type ImportName,
} from "./edits.ts";
import { findAssertCalls, findAssertions, findExpectCalls, findTestCalls, type AssertCall, type Assertion, type ExpectCall, type Runner, type TestCall, type TestKind } from "./tests.ts";
import { findProjects, projectOf, type Project } from "./version.ts";
import {
  findViUsesIn,
  readHoisted,
  readModuleMock,
  readTimerCall,
  type FactoryExport,
  type Hoisted,
  type ModuleMock,
  type TimerCall,
  type ViCategory,
  type ViUse,
} from "./vi.ts";

export type {
  AssertCall,
  Assertion,
  ConfigFileOptions,
  ConfigOption,
  EnsureImportsOptions,
  ExpectCall,
  FactoryExport,
  Hoisted,
  Import,
  ImportName,
  ModuleMock,
  OpaqueBinding,
  Project,
  TestCall,
  TestKind,
  TimerCall,
  ViCategory,
  ViUse,
  VitestConfig,
};
export { CONFIG_NAMES, FAKE_TIMER_OPTIONS, GLOBALS, configFileText, fakeTimersOptionsText, importText, mockCallText };

export const SNAPSHOT_MATCHERS = new Set([
  "toMatchSnapshot", "toMatchInlineSnapshot", "toThrowErrorMatchingSnapshot", "toThrowErrorMatchingInlineSnapshot", "toMatchFileSnapshot",
]);
const MODIFIERS = new Set(["only", "skip", "todo", "each", "for", "concurrent", "sequential", "fails", "skipIf", "runIf", "shuffle", "extend", "scoped"]);
const TABLE_MODIFIERS = new Set(["each", "for", "skipIf", "runIf"]);

/** Vitest's default `include`: `**\/*.{test,spec}.?(c|m)[jt]s?(x)`. */
export function isDefaultTestFile(path: string): boolean {
  return /\.(test|spec)\.[cm]?[jt]sx?$/.test(path);
}

export interface VitestOptions {
  /**
   * Check that each file's project declares Vitest 3 and throw when it
   * doesn't. Default true; false reads the file as Vitest 3 anyway.
   */
  checkVersion?: boolean;
  /**
   * Read unimported `describe`, `it`, `expect`, `vi`... as Vitest's.
   * Default: what the project's config says (`test.globals`).
   */
  globals?: boolean;
}

/**
 * Vitest 3's view of the target, for the step it is called in. Every helper
 * takes a node (or a path) and works on the project that file is in: the
 * nearest package declaring `vitest`, else the nearest vitest.config. It
 * throws when that package declares another major, unless
 * `{ checkVersion: false }`.
 */
export function vitest(options: VitestOptions = {}) {
  for (const key of Object.keys(options)) if (key !== "checkVersion" && key !== "globals") throw new Error(`vitest: unknown option ${key}`);
  const check = options.checkVersion !== false;
  const project = (node: SgNode | string): Project => projectOf(typeof node === "string" ? node : fileOf(node), check);
  const configOf = (node: SgNode | string): VitestConfig | null => {
    const file = project(node).configFile;
    return file ? readConfig(file) : null;
  };
  const globals = (node: SgNode | string): boolean => options.globals ?? configOf(node)?.globals === true;
  const runnerFor = (node: SgNode): Runner => {
    const on = globals(node);
    return {
      exportOf: (id) => exportOf(id, on),
      suites: new Set(["describe", "suite"]),
      tests: new Set(["it", "test", "bench"]),
      hooks: new Set(["beforeAll", "afterAll", "beforeEach", "afterEach", "onTestFailed", "onTestFinished"]),
      modifiers: MODIFIERS,
      tableModifiers: TABLE_MODIFIERS,
      focusedNames: new Set(),
      skippedNames: new Set(),
      snapshotMatchers: SNAPSHOT_MATCHERS,
    };
  };
  const calls = (node: SgNode, kind?: TestKind): TestCall[] => {
    const all = findTestCalls(node, runnerFor(node));
    return kind ? all.filter((c) => c.kind === kind) : all;
  };
  const viUses = (node: SgNode): ViUse[] => {
    const on = globals(node);
    const names = new Set(["vi", "vitest", ...findImportsIn(node).filter((i) => i.name === "vi" || i.name === "vitest").map((i) => i.local)]);
    return findViUsesIn(node, [...names], (id) => {
      const name = exportOf(id, on);
      return name === "vi" || name === "vitest";
    });
  };

  return {
    // ── Projects and config ──
    /** The packages in the target declaring Vitest 3 (any major, with `checkVersion: false`). */
    findProjects: (): Project[] => findProjects(check),
    /** The project `node`'s file is in. */
    projectOf: project,
    /** The config file Vitest loads for `node`'s project, read; null when there is none. */
    configOf,
    /** A config file, read: its `test` options and `globals`. */
    readConfig: (file: string): VitestConfig => readConfig(file),
    /** The vitest.config or vite.config in a directory, or null. */
    configFileIn: (dir: string): string | null => configFileIn(dir),
    /** Whether unimported test APIs in `node`'s file are Vitest's (`test.globals`, or the `globals` option). */
    globalsEnabled: globals,
    /** Whether a path matches Vitest's default `include`. */
    isTestFile: (path: string): boolean => isDefaultTestFile(path),

    // ── Imports ──
    /** The named imports of `vitest` in `node`'s file. */
    findImports: (node: SgNode): Import[] => (project(node), findImportsIn(node)),
    /** Namespace and default imports, `require()` and `import()` of `vitest`, which the model can't follow by name. */
    findOpaqueBindings: (node: SgNode): OpaqueBinding[] => (project(node), findOpaqueBindingsIn(node)),
    /** The `vitest` export an identifier refers to (through its import, or as a global), or null. */
    exportOf: (identifier: SgNode): string | null => exportOf(identifier, globals(identifier)),

    // ── Suites, tests, hooks ──
    /** Every `describe`/`suite`, `it`/`test`/`bench` and hook call in `node`'s subtree, outer first. */
    findTestCalls: (node: SgNode): TestCall[] => calls(node),
    findSuites: (node: SgNode): TestCall[] => calls(node, "suite"),
    findTests: (node: SgNode): TestCall[] => calls(node, "test"),
    findHooks: (node: SgNode): TestCall[] => calls(node, "hook"),
    /** Tests and suites marked `.only`. */
    findFocused: (node: SgNode): TestCall[] => calls(node).filter((c) => c.focused),
    /** Tests and suites marked `.skip` or `.todo`. */
    findSkipped: (node: SgNode): TestCall[] => calls(node).filter((c) => c.skipped),

    // ── Assertions ──
    /** `expect(...)` and test-context matcher calls in `node`'s subtree, each with the test or hook it runs in (an index into `findTestCalls` of the same node). */
    findAssertions: (node: SgNode): Assertion[] => {
      const runner = runnerFor(node);
      return findAssertions(node, runner, findTestCalls(node, runner));
    },
    /** Calls to Vitest's `assert` and its methods, with the same ownership indices as `findAssertions`. */
    findAssertCalls: (node: SgNode): AssertCall[] => {
      const runner = runnerFor(node);
      return findAssertCalls(node, runner, findTestCalls(node, runner));
    },
    /** Calls on `expect` itself: `expect.assertions(n)`, `expect.extend(...)`. */
    findExpectCalls: (node: SgNode): ExpectCall[] => findExpectCalls(node, runnerFor(node)),

    // ── vi ──
    /** Every reference to `vi` (or `vitest`) in `node`'s subtree. */
    findViUses: viUses,
    /** `vi.mock`, `vi.doMock`, `vi.unmock`, `vi.doUnmock`, with their factories' exports and captured bindings. */
    findModuleMocks: (node: SgNode): ModuleMock[] => viUses(node).map(readModuleMock).filter((m): m is ModuleMock => !!m),
    /** `vi.hoisted(...)` calls. */
    findHoisted: (node: SgNode): Hoisted[] => viUses(node).map(readHoisted).filter((h): h is Hoisted => !!h),
    /** `vi.useFakeTimers(...)` and the other timer calls. */
    findTimerCalls: (node: SgNode): TimerCall[] => viUses(node).map(readTimerCall).filter((t): t is TimerCall => !!t),

    // ── Edits ──
    /** Import `names` from `vitest` in `node`'s file (into its named import, else a new one at the top); `{ name, as }` imports under another local name. */
    ensureImports: (node: SgNode, names: ImportName[], opts?: EnsureImportsOptions): CommitChange[] => {
      project(node);
      for (const n of names) {
        const name = typeof n === "string" ? n : n.name;
        if (!GLOBALS.has(name)) throw new Error(`vitest: ${name} isn't a vitest export the model knows`);
      }
      return ensureImportsIn(node, names, opts);
    },
    /** `import { a, b as c } from "vitest";` as text, for a migration that places the statement itself. Throws on names `vitest` doesn't export. */
    importText: (names: ImportName[]): string => {
      for (const n of names) {
        const name = typeof n === "string" ? n : n.name;
        if (!GLOBALS.has(name)) throw new Error(`vitest: ${name} isn't a vitest export the model knows`);
      }
      return importText(names);
    },
    /** `vi.mock("./x", factory)` as text. */
    mockCallText,
    /** A `vi.useFakeTimers` options object as text; throws on option names Vitest 3 doesn't have. */
    fakeTimersOptionsText,
    /** A vitest.config's text. */
    configFileText,
    /** Create a vitest.config.mjs (or `name`) in `dir`. */
    createConfig: (dir: string, test: Record<string, unknown>, opts?: ConfigFileOptions & { name?: string }): CommitChange[] => createConfig(dir, test, opts),
    /** Set one `test` option of a config (value as source text). */
    setTestOption: (config: VitestConfig, key: string, valueText: string): CommitChange[] => setTestOptionIn(config, key, valueText),
  };
}

export type Vitest3 = ReturnType<typeof vitest>;
