// @codemod-models/jest-29: Jest 29 for jssg codemods.

import type { SgNode } from "codemod/ast-grep";
import type { CommitChange } from "codemod/workflow";
import { fileOf } from "./ast.ts";
import { exportOf, findImportsIn, findOpaqueBindingsIn, GLOBALS, type Import, type OpaqueBinding } from "./bindings.ts";
import { CONFIG_NAMES, configFilesIn, exportedConfig, readConfig, type ConfigOption, type JestConfig } from "./config.ts";
import { ensureImportsIn, unfocusIn, unskipIn } from "./edits.ts";
import {
  FAKE_TIMER_OPTIONS,
  findJestUsesIn,
  readModuleMock,
  readTimerCall,
  type FactoryExport,
  type JestCategory,
  type JestUse,
  type ModuleMock,
  type TimerCall,
} from "./jest.ts";
import { findAssertions, findExpectCalls, findTestCalls, type Assertion, type ExpectCall, type Runner, type TestCall, type TestKind } from "./tests.ts";
import { findProjects, projectOf, type Project } from "./version.ts";

export type {
  Assertion,
  ConfigOption,
  ExpectCall,
  FactoryExport,
  Import,
  JestCategory,
  JestConfig,
  JestUse,
  ModuleMock,
  OpaqueBinding,
  Project,
  TestCall,
  TestKind,
  TimerCall,
};
export { CONFIG_NAMES, FAKE_TIMER_OPTIONS, GLOBALS };

export const SNAPSHOT_MATCHERS = new Set(["toMatchSnapshot", "toMatchInlineSnapshot", "toThrowErrorMatchingSnapshot", "toThrowErrorMatchingInlineSnapshot"]);
const MODIFIERS = new Set(["only", "skip", "todo", "each", "concurrent", "failing"]);
const TABLE_MODIFIERS = new Set(["each"]);

/** Jest's default `testMatch`: `**\/__tests__/**\/*.[jt]s?(x)` and `**\/?(*.)+(spec|test).[jt]s?(x)`. */
export function isDefaultTestFile(path: string): boolean {
  return /(^|\/)__tests__\/.*\.[jt]sx?$/.test(path) || /(^|\/|\.)(spec|test)\.[jt]sx?$/.test(path);
}

export interface JestOptions {
  /**
   * Check that each file's project declares Jest 29 and throw when it
   * doesn't. Default true; false reads the file as Jest 29 anyway.
   */
  checkVersion?: boolean;
  /** Read unimported `describe`, `it`, `expect`, `jest`... as Jest's. Default: true unless the config says `injectGlobals: false`. */
  globals?: boolean;
}

/**
 * Jest 29's view of the target, for the step it is called in. Every helper
 * takes a node (or a path) and works on that file's project: the nearest
 * package declaring `jest` (or with a "jest" key), else the nearest
 * directory with a jest.config.*. It throws when that package declares
 * another major, unless `{ checkVersion: false }`.
 */
export function jest(options: JestOptions = {}) {
  for (const key of Object.keys(options)) if (key !== "checkVersion" && key !== "globals") throw new Error(`jest: unknown option ${key}`);
  const check = options.checkVersion !== false;
  const project = (node: SgNode | string): Project => projectOf(typeof node === "string" ? node : fileOf(node), check);
  const configOf = (node: SgNode | string): JestConfig | null => {
    const p = project(node);
    if (p.configFiles.length) return readConfig(p.configFiles[0]);
    if (p.packageJsonConfig) return readConfig(p.dir === "." ? "package.json" : `${p.dir}/package.json`);
    return null;
  };
  const globals = (node: SgNode | string): boolean => options.globals ?? configOf(node)?.values?.injectGlobals !== false;
  const legacyTimers = (node: SgNode): boolean => {
    const values = configOf(node)?.values;
    const fake = values?.fakeTimers;
    return values?.timers === "legacy" || (!!fake && typeof fake === "object" && !Array.isArray(fake) && fake.legacyFakeTimers === true);
  };
  const runnerFor = (node: SgNode): Runner => {
    const on = globals(node);
    return {
      exportOf: (id) => exportOf(id, on),
      suites: new Set(["describe", "fdescribe", "xdescribe"]),
      tests: new Set(["it", "fit", "xit", "test", "xtest"]),
      hooks: new Set(["beforeAll", "afterAll", "beforeEach", "afterEach"]),
      modifiers: MODIFIERS,
      tableModifiers: TABLE_MODIFIERS,
      focusedNames: new Set(["fit", "fdescribe"]),
      skippedNames: new Set(["xit", "xtest", "xdescribe"]),
      snapshotMatchers: SNAPSHOT_MATCHERS,
    };
  };
  const calls = (node: SgNode, kind?: TestKind): TestCall[] => {
    project(node);
    const all = findTestCalls(node, runnerFor(node));
    return kind ? all.filter((c) => c.kind === kind) : all;
  };
  const jestUses = (node: SgNode): JestUse[] => {
    const on = globals(node);
    const names = new Set(["jest", ...findImportsIn(node).filter((i) => i.name === "jest").map((i) => i.local)]);
    return findJestUsesIn(node, [...names], (id) => exportOf(id, on) === "jest");
  };

  return {
    // ── Projects and config ──
    /** The packages in the target declaring Jest 29 (any major, with `checkVersion: false`). */
    findProjects: (): Project[] => findProjects(check),
    /** The project `node`'s file is in. */
    projectOf: project,
    /** The project's config (its jest.config.*, else package.json "jest"), read; null when it has none. */
    configOf,
    /** A jest.config.* or package.json, read. */
    readConfig: (file: string): JestConfig => readConfig(file),
    /** The jest.config.* files in a directory. */
    configFilesIn: (dir: string): string[] => configFilesIn(dir),
    /** A config file root's exported object, and whether the file holds nothing else. */
    exportedConfig,
    /** Whether unimported test APIs in `node`'s file are Jest's (`injectGlobals`, or the `globals` option). */
    globalsEnabled: globals,
    /** Whether a path matches Jest's default `testMatch`. */
    isTestFile: (path: string): boolean => isDefaultTestFile(path),

    // ── Imports ──
    /** The named imports of `@jest/globals` in `node`'s file. */
    findImports: (node: SgNode): Import[] => (project(node), findImportsIn(node)),
    /** Namespace and default imports, `require()` and `import()` of `@jest/globals`. */
    findOpaqueBindings: (node: SgNode): OpaqueBinding[] => (project(node), findOpaqueBindingsIn(node)),
    /** The Jest export an identifier refers to (through `@jest/globals`, or as a global), or null. */
    exportOf: (identifier: SgNode): string | null => exportOf(identifier, globals(identifier)),

    // ── Suites, tests, hooks ──
    findTestCalls: (node: SgNode): TestCall[] => calls(node),
    findSuites: (node: SgNode): TestCall[] => calls(node, "suite"),
    findTests: (node: SgNode): TestCall[] => calls(node, "test"),
    findHooks: (node: SgNode): TestCall[] => calls(node, "hook"),
    /** `.only`, `fit` and `fdescribe`. */
    findFocused: (node: SgNode): TestCall[] => calls(node).filter((c) => c.focused),
    /** `.skip`, `.todo`, `xit`, `xtest` and `xdescribe`. */
    findSkipped: (node: SgNode): TestCall[] => calls(node).filter((c) => c.skipped),

    // ── Assertions ──
    /** `expect(...)` matcher calls, each with the test or hook it runs in (an index into `findTestCalls` of the same node). */
    findAssertions: (node: SgNode): Assertion[] => {
      project(node);
      const runner = runnerFor(node);
      return findAssertions(node, runner, findTestCalls(node, runner));
    },
    findExpectCalls: (node: SgNode): ExpectCall[] => (project(node), findExpectCalls(node, runnerFor(node))),

    // ── jest ──
    /** Every reference to `jest` in `node`'s subtree, types (`jest.Mock`) included. */
    findJestUses: jestUses,
    /** `jest.mock` and friends, with factories, exports, `requireActual` and captured bindings. */
    findModuleMocks: (node: SgNode): ModuleMock[] => {
      const uses = jestUses(node);
      return uses.map((u) => readModuleMock(u, uses)).filter((m): m is ModuleMock => !!m);
    },
    /** Timer calls; `useFakeTimers` with its options and modern or legacy mode (config included). */
    findTimerCalls: (node: SgNode): TimerCall[] => {
      const legacy = legacyTimers(node);
      return jestUses(node).map((u) => readTimerCall(u, legacy)).filter((t): t is TimerCall => !!t);
    },

    // ── Edits ──
    /** Import `names` from `@jest/globals` in `node`'s file. */
    ensureImports: (node: SgNode, names: string[]): CommitChange[] => {
      project(node);
      for (const name of names) if (!GLOBALS.has(name)) throw new Error(`jest: ${name} isn't an @jest/globals export the model knows`);
      return ensureImportsIn(node, names);
    },
    /** Drop a test's or suite's focus: `.only`, `fit` to `it`, `fdescribe` to `describe`. */
    unfocus: (call: TestCall): CommitChange[] => unfocusIn(call),
    /** Drop `.skip`, `xit` to `it`, `xtest` to `test`, `xdescribe` to `describe`. */
    unskip: (call: TestCall): CommitChange[] => unskipIn(call),
  };
}

export type Jest29 = ReturnType<typeof jest>;
