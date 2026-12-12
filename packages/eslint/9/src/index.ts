// @codemod-models/eslint-9: ESLint 9's flat config (eslint.config.*) for jssg codemods.

import type { SgNode } from "codemod/ast-grep";
import type { CommitChange } from "codemod/workflow";
import { dirOf, fileOf, rootOf, type Dict, type Static } from "./ast.ts";
import {
  bindingsIn,
  CONFIG_NAMES,
  configFilesIn,
  ESLINTRC_MODULE,
  HELPER_MODULES,
  OBJECT_KEYS,
  readFlatConfig,
  readSeverity,
  rulePlugin,
  TSESLINT_MODULE,
  type Binding,
  type ConfigObject,
  type FlatCompatCall,
  type FlatCompatMethod,
  type FlatCompatUse,
  type FlatConfigFile,
  type FlatElement,
  type FlatRule,
  type Severity,
} from "./config.ts";
import {
  addIgnores,
  appendElement,
  compatCallText,
  configFileText,
  createConfig,
  ensureImport,
  flatCompatSetup,
  ignoresText,
  importText,
  prependElement,
  setKey,
  setRule,
  type ConfigFileSpec,
  type ImportSpec,
} from "./edits.ts";
import { ancestors, findProjects, projectOf, type Project } from "./version.ts";

export type { Binding, ConfigFileSpec, ConfigObject, Dict, FlatCompatCall, FlatCompatMethod, FlatCompatUse, FlatConfigFile, FlatElement, FlatRule, ImportSpec, Project, Severity, Static };
export { CONFIG_NAMES, ESLINTRC_MODULE, HELPER_MODULES, OBJECT_KEYS, TSESLINT_MODULE };
export { compatCallText, configFileText, flatCompatSetup, ignoresText, importText, readSeverity, rulePlugin };

export interface EslintOptions {
  /**
   * Check that a config's package declares ESLint 9 and throw when it
   * declares another major or nothing declares eslint. Default true; false
   * reads and writes flat configs anywhere (a migration still on ESLint 8).
   */
  checkVersion?: boolean;
}

/** The value a rule's setting has: severity alone, or `[severity, ...options]`. */
export function ruleValueText(severity: Severity | 0 | 1 | 2, options: Static[] = []): string {
  return options.length ? JSON.stringify([severity, ...options]) : JSON.stringify(severity);
}

/**
 * ESLint 9's view of the target's flat config, for the step it is called
 * in. Helpers check the config's package (the nearest package.json
 * declaring `eslint`) is on ESLint 9, unless `{ checkVersion: false }`.
 */
export function eslint(options: EslintOptions = {}) {
  for (const key of Object.keys(options)) if (key !== "checkVersion") throw new Error(`eslint: unknown option ${key}`);
  const check = options.checkVersion !== false;
  const pathOf = (node: SgNode | string) => (typeof node === "string" ? node : fileOf(node));

  return {
    // ── Packages ──
    /** The packages declaring ESLint 9 (any major, with `checkVersion: false`). */
    findProjects: (): Project[] => findProjects(check),
    /** The package of a file or path; null when nothing declares eslint and `checkVersion` is off. */
    projectOf: (node: SgNode | string): Project | null => projectOf(pathOf(node), check),

    // ── Config files ──
    /** The flat configs in a directory, in ESLint's order (`.js`, `.mjs`, `.cjs`, `.ts`, `.mts`, `.cts`). */
    configFilesIn: (dir: string): string[] => configFilesIn(dir),
    /** The flat config ESLint 9 uses for a file run from its directory: the first in the nearest directory at or above it that has one. */
    configFor: (path: string): string | null => {
      for (const dir of [dirOf(path), ...ancestors(path).slice(1)]) {
        const found = configFilesIn(dir)[0];
        if (found) return found;
      }
      return null;
    },
    /** A flat config, read: wrapper, elements and config objects, imports, FlatCompat uses. Pass a root (of a config file) or a path. */
    readConfig: (node: SgNode | string): FlatConfigFile => {
      const path = pathOf(node);
      projectOf(path, check);
      return typeof node === "string" ? readFlatConfig(rootOf(node), node) : readFlatConfig(node.getRoot().root(), path);
    },
    /** The imports and top-level requires of a file. */
    findBindings: (root: SgNode): Binding[] => bindingsIn(root),

    // ── Edits ──
    /** Add an element (source text) at the end of the config array (or the wrapper's arguments). */
    appendElement: (config: FlatConfigFile, text: string): CommitChange[] => appendElement(config, text),
    /** Add an element at the start. */
    prependElement: (config: FlatConfigFile, text: string): CommitChange[] => prependElement(config, text),
    /** Set a rule in a config object (`valueText` is source: `"off"`, `["error", "always"]`). */
    setRule: (object: ConfigObject, rule: string, valueText: string): CommitChange[] => setRule(object, rule, valueText),
    /** Set any key of a config object. */
    setKey: (object: ConfigObject, key: string, valueText: string): CommitChange[] => setKey(object, key, valueText),
    /** Add global ignores, to the existing global ignores element or as a new first element. */
    addIgnores: (config: FlatConfigFile, patterns: string[]): CommitChange[] => addIgnores(config, patterns),
    /** Make a module's default or named export available (import or require, by the file's module syntax). */
    ensureImport: (config: FlatConfigFile, root: SgNode, request: { from: string; default?: string; name?: string }) => ensureImport(config, root, request),
    /** A new flat config file in `dir` (`eslint.config.js` unless `name`). */
    createConfig: (dir: string, spec: ConfigFileSpec, name?: string): CommitChange[] => createConfig(dir, spec, name),
  };
}

export type Eslint9 = ReturnType<typeof eslint>;
