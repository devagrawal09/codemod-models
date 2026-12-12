// @codemod-models/mocha-10: Mocha 10 for jssg codemods.

import type { SgNode } from "codemod/ast-grep";
import type { CommitChange } from "codemod/workflow";
import { fileOf } from "./ast.ts";
import { EXPORTS, exportOf, findImportsIn, findOpaqueBindingsIn, UI_GLOBALS, type Import, type OpaqueBinding } from "./bindings.ts";
import { CONFIG_NAMES, configFilesIn, DEFAULT_SPEC, readConfig, readYaml, stripJsonc, type ConfigOption, type MochaConfig } from "./config.ts";
import { ensureImportsIn, unfocusIn, unskipIn } from "./edits.ts";
import { findTestCalls, HOOKS, type ContextUse, type HookPhase, type TestCall, type TestKind } from "./tests.ts";
import { findProjects, projectOf, type Project } from "./version.ts";

export type { ConfigOption, ContextUse, HookPhase, Import, MochaConfig, OpaqueBinding, Project, TestCall, TestKind };
export { CONFIG_NAMES, DEFAULT_SPEC, EXPORTS, HOOKS, UI_GLOBALS, readYaml, stripJsonc };

export type Ui = "bdd" | "tdd" | "qunit" | "exports";

/** One reference to a Mocha export: in a suite, test or hook call, or anywhere else (`const t = it`, `it.retries(2)`). */
export interface ApiUse {
  /** The identifier. */
  node: SgNode;
  api: string;
  /** The suite, test or hook call it names, by index into `findTestCalls` of the same node; null when it isn't one. */
  call: number | null;
}

/** Which files Mocha runs: its `spec` globs (relative to the project), `extension` and `recursive`. */
export interface Spec {
  spec: string[];
  extension: string[];
  recursive: boolean;
  /** `spec` came from the config (or the defaults). */
  fromConfig: boolean;
}

/** A glob (`*`, `**`, `?`, `{a,b}`) as a RegExp over `/`-separated paths. */
export function globToRegExp(glob: string): RegExp {
  let out = "";
  const g = glob.replace(/^\.\//, "");
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === "*" && g[i + 1] === "*") {
      out += g[i + 2] === "/" ? "(?:.*/)?" : ".*";
      i += g[i + 2] === "/" ? 2 : 1;
    } else if (c === "*") out += "[^/]*";
    else if (c === "?") out += "[^/]";
    else if (c === "{") {
      const end = g.indexOf("}", i);
      out += `(?:${g.slice(i + 1, end).split(",").map((s) => s.replace(/[.+^$()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*")).join("|")})`;
      i = end;
    } else out += c.replace(/[.+^$()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${out}$`);
}

export interface MochaOptions {
  /**
   * Check that each file's project declares Mocha 10 and throw when it
   * doesn't. Default true; false reads the file as Mocha 10 anyway.
   */
  checkVersion?: boolean;
  /** Read unimported `describe`, `it`... as Mocha's. Default true (Mocha injects its interface's globals). */
  globals?: boolean;
  /** The interface. Default: the config's `ui`, else `bdd`. */
  ui?: Ui;
}

/**
 * Mocha 10's view of the target, for the step it is called in. Every helper
 * takes a node (or a path) and works on that file's project: the nearest
 * package declaring `mocha` (or with a "mocha" key), else the nearest
 * directory with a .mocharc.*. It throws when that package declares another
 * major, unless `{ checkVersion: false }`.
 */
export function mocha(options: MochaOptions = {}) {
  for (const key of Object.keys(options)) if (!["checkVersion", "globals", "ui"].includes(key)) throw new Error(`mocha: unknown option ${key}`);
  const check = options.checkVersion !== false;
  const project = (node: SgNode | string): Project => projectOf(typeof node === "string" ? node : fileOf(node), check);
  const configOf = (node: SgNode | string): MochaConfig | null => {
    const p = project(node);
    if (p.configFiles.length) return readConfig(p.configFiles[0]);
    if (p.packageJsonConfig) return readConfig(p.dir === "." ? "package.json" : `${p.dir}/package.json`);
    return null;
  };
  const uiOf = (node: SgNode | string): Ui => {
    if (options.ui) return options.ui;
    const ui = configOf(node)?.values?.ui;
    return ui === "tdd" || ui === "qunit" || ui === "exports" ? ui : "bdd";
  };
  const globalsOf = (node: SgNode | string): ReadonlySet<string> => (options.globals === false ? new Set() : (UI_GLOBALS[uiOf(node)] ?? new Set()));
  const resolver = (node: SgNode) => {
    const globals = globalsOf(node);
    const imports = findImportsIn(node);
    return (id: SgNode) => exportOf(id, globals, imports);
  };
  const calls = (node: SgNode, kind?: TestKind): TestCall[] => {
    project(node);
    const all = findTestCalls(node, resolver(node));
    return kind ? all.filter((c) => c.kind === kind) : all;
  };
  const specOf = (node: SgNode | string): Spec => {
    const values = configOf(node)?.values;
    const list = (v: unknown): string[] | null => (typeof v === "string" ? [v] : Array.isArray(v) && v.every((x) => typeof x === "string") ? (v as string[]) : null);
    const spec = list(values?.spec);
    return {
      spec: spec ?? DEFAULT_SPEC,
      extension: list(values?.extension) ?? ["js", "cjs", "mjs"],
      recursive: values?.recursive === true,
      fromConfig: !!spec,
    };
  };

  return {
    // ── Projects and config ──
    /** The packages in the target declaring Mocha 10 (any major, with `checkVersion: false`). */
    findProjects: (): Project[] => findProjects(check),
    /** The project `node`'s file is in. */
    projectOf: project,
    /** The config Mocha loads for the project (the first .mocharc.* in its order, else package.json "mocha"), read; null when it has none. */
    configOf,
    /** A .mocharc.* or package.json, read. */
    readConfig: (file: string): MochaConfig => readConfig(file),
    /** The .mocharc.* files in a directory, in Mocha's order. */
    configFilesIn: (dir: string): string[] => configFilesIn(dir),
    /** The interface: `ui` from the config (or the option), else `bdd`. */
    uiOf,
    /** Whether unimported test APIs in `node`'s file are Mocha's. */
    globalsEnabled: (node: SgNode | string): boolean => globalsOf(node).size > 0,
    /** Which files Mocha runs: `spec`, `extension`, `recursive` (Mocha's defaults when the config has none). */
    specOf,
    /** Whether a target path is one of the project's spec files (a directory spec takes its files, or every level with `recursive`). */
    isTestFile: (path: string): boolean => {
      const p = project(path);
      const rel = p.dir === "." ? path : path.slice(p.dir.length + 1);
      const { spec, extension, recursive } = specOf(path);
      const ext = new RegExp(`\\.(${extension.map((e) => e.replace(/^\./, "").replace(/[.]/g, "\\.")).join("|")})$`);
      return spec.some((s) => {
        const glob = s.replace(/^\.\//, "").replace(/\/$/, "");
        if (/[*?{]/.test(glob)) return globToRegExp(glob).test(rel);
        if (rel === glob) return true;
        if (!rel.startsWith(glob + "/") || !ext.test(rel)) return false;
        return recursive || !rel.slice(glob.length + 1).includes("/");
      });
    },

    // ── Imports ──
    /** The named bindings of `mocha` in `node`'s file: `import { it } from "mocha"`, `const { it } = require("mocha")`, `const it = require("mocha").it`. */
    findImports: (node: SgNode): Import[] => (project(node), findImportsIn(node)),
    /** Namespace, default and side-effect imports, other `require("mocha")` uses and `import("mocha")`. */
    findOpaqueBindings: (node: SgNode): OpaqueBinding[] => (project(node), findOpaqueBindingsIn(node)),
    /** The Mocha export an identifier refers to (through an import or require, or as a global), or null. */
    exportOf: (identifier: SgNode): string | null => resolver(identifier)(identifier),
    /** Every reference to a Mocha export in `node`'s subtree, with the call it names. */
    findApiUses: (node: SgNode): ApiUse[] => {
      project(node);
      const resolve = resolver(node);
      const all = findTestCalls(node, resolve);
      const out: ApiUse[] = [];
      for (const id of node.findAll({ rule: { kind: "identifier" } })) {
        const parent = id.parent();
        const kind = parent?.kind();
        const at = id.range().start.index;
        if (kind === "import_specifier") continue;
        if (kind === "variable_declarator" && parent!.field("name")?.range().start.index === at) continue;
        if (kind === "pair_pattern" && parent!.field("value")?.range().start.index === at) continue;
        const api = resolve(id);
        if (!api) continue;
        const call = all.find((c) => c.apiNode.range().start.index === id.range().start.index);
        out.push({ node: id, api, call: call?.index ?? null });
      }
      return out;
    },

    // ── Suites, tests, hooks ──
    /** Every suite, test and hook call in `node`'s subtree, outer first. */
    findTestCalls: (node: SgNode): TestCall[] => calls(node),
    findSuites: (node: SgNode): TestCall[] => calls(node, "suite"),
    findTests: (node: SgNode): TestCall[] => calls(node, "test"),
    findHooks: (node: SgNode): TestCall[] => calls(node, "hook"),
    /** `.only`. */
    findFocused: (node: SgNode): TestCall[] => calls(node).filter((c) => c.focused),
    /** `.skip`, `xit`, `xdescribe`..., and pending tests. */
    findSkipped: (node: SgNode): TestCall[] => calls(node).filter((c) => c.skipped),
    /** Tests and hooks whose callback takes Mocha's `done`. */
    findDoneCallbacks: (node: SgNode): TestCall[] => calls(node).filter((c) => c.kind !== "suite" && c.doneNode),
    /** Calls whose callback uses the Mocha context (`this.timeout`, `this.skip()`...). */
    findContextUses: (node: SgNode): TestCall[] => calls(node).filter((c) => c.context.length > 0),

    // ── Edits ──
    /** Import `names` from `mocha` in `node`'s file. */
    ensureImports: (node: SgNode, names: string[]): CommitChange[] => {
      project(node);
      for (const name of names) if (!EXPORTS.has(name)) throw new Error(`mocha: ${name} isn't a mocha export the model knows`);
      return ensureImportsIn(node, names);
    },
    /** Drop `.only`. */
    unfocus: (call: TestCall): CommitChange[] => unfocusIn(call),
    /** Drop `.skip`; `xit` to `it`, `xdescribe` to `describe`, `xcontext` to `context`, `xspecify` to `specify`. */
    unskip: (call: TestCall): CommitChange[] => unskipIn(call),
  };
}

export type Mocha10 = ReturnType<typeof mocha>;
