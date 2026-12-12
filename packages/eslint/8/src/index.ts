// @codemod-models/eslint-8: ESLint 8's legacy config (.eslintrc.*, package.json "eslintConfig", .eslintignore) for jssg codemods.

import { parse, type SgNode } from "codemod/ast-grep";
import { remove } from "codemod/ast-edit";
import { deleteFile, files } from "codemod/files";
import type { CommitChange } from "codemod/workflow";
import { dirOf, fileOf, readText, type Dict, type Static } from "./ast.ts";
import {
  CONFIG_NAMES,
  configFilesIn,
  exportedConfig,
  findConfigFiles,
  ignoreFileIn,
  LEGACY_FILES,
  OVERRIDE_KEYS,
  readConfig,
  readRule,
  readValues,
  SKIP_DIRS,
  TOP_KEYS,
  type ConfigBody,
  type ConfigOption,
  type IgnoreFile,
  type LegacyConfig,
  type Override,
  type RuleSetting,
  type Severity,
  type TopConfig,
} from "./config.ts";
import { findInlineComments, type InlineComment, type InlineKind } from "./inline.ts";
import { isPath, normalizePackageName, readExtends, readParser, readPlugin, rulePlugin, shorthandName, type ExtendsRef, type ParserRef, type PluginRef } from "./naming.ts";
import { ancestors, findProjects, installedPackage, projectOf, type InstalledPackage, type Project } from "./version.ts";

export type {
  ConfigBody,
  ConfigOption,
  Dict,
  ExtendsRef,
  IgnoreFile,
  InlineComment,
  InlineKind,
  InstalledPackage,
  LegacyConfig,
  Override,
  ParserRef,
  PluginRef,
  Project,
  RuleSetting,
  Severity,
  Static,
  TopConfig,
};
export { CONFIG_NAMES, LEGACY_FILES, OVERRIDE_KEYS, SKIP_DIRS, TOP_KEYS };
export { isPath, normalizePackageName, readExtends, readParser, readPlugin, readRule, rulePlugin, shorthandName };

export interface EslintOptions {
  /**
   * Check that a config's package declares ESLint 8 and throw when it
   * declares another major or nothing declares eslint. Default true; false
   * reads any legacy config.
   */
  checkVersion?: boolean;
}

/**
 * ESLint 8's view of the target's legacy config, for the step it is called
 * in. Helpers that read a config check its package (the nearest package.json
 * declaring `eslint`) is on ESLint 8, unless `{ checkVersion: false }`.
 */
export function eslint(options: EslintOptions = {}) {
  for (const key of Object.keys(options)) if (key !== "checkVersion") throw new Error(`eslint: unknown option ${key}`);
  const check = options.checkVersion !== false;
  const pathOf = (node: SgNode | string) => (typeof node === "string" ? node : fileOf(node));
  const read = (file: string): LegacyConfig => {
    projectOf(file, check);
    return readConfig(file);
  };
  /** The configs ESLint 8 merges for a file: the active config of each directory from the file's up, stopping after one with `root: true`. */
  const configChain = (node: SgNode | string): LegacyConfig[] => {
    const path = pathOf(node);
    projectOf(path, check);
    const out: LegacyConfig[] = [];
    for (const dir of ancestors(path)) {
      const active = configFilesIn(dir)[0];
      if (!active) continue;
      const config = readConfig(active);
      out.push(config);
      if (config.config?.root === true) break;
    }
    return out;
  };

  return {
    // ── Packages ──
    /** The packages declaring ESLint 8 (any major, with `checkVersion: false`). */
    findProjects: (): Project[] => findProjects(check),
    /** The package of a file or path; null when nothing declares eslint and `checkVersion` is off. */
    projectOf: (node: SgNode | string): Project | null => projectOf(pathOf(node), check),

    // ── Config files ──
    /** Every legacy config in the target, package.json "eslintConfig" included, outside node_modules, dist, build, coverage and vendor. */
    findConfigFiles: (): string[] => findConfigFiles(),
    /** The legacy configs in a directory, in ESLint's order: `.eslintrc.js`, `.cjs`, `.yaml`, `.yml`, `.json`, `.eslintrc`, package.json. */
    configFilesIn: (dir: string): string[] => configFilesIn(dir),
    /** The config ESLint 8 uses in a directory (the first of `configFilesIn`), or null. */
    activeConfigIn: (dir: string): string | null => configFilesIn(dir)[0] ?? null,
    /** A legacy config, read: format, whether it's static, its values and typed config, comments. */
    readConfig: read,
    /** The legacy config of `node`'s file (the root of a config file), read. */
    configOf: (node: SgNode | string): LegacyConfig => read(pathOf(node)),
    configChain,
    /** A JavaScript config root's exported value, how it exports, and whether the file holds nothing else. */
    exportedConfig: (root: SgNode) => exportedConfig(root),
    /** A config's values typed: env, globals, extends, plugins, parser, rules, overrides... */
    readValues: (values: Dict): TopConfig => readValues(values),
    /** `dir`'s .eslintignore patterns, or null. */
    ignoreFileIn: (dir: string): IgnoreFile | null => ignoreFileIn(dir),

    // ── Source files ──
    /** `eslint`, `eslint-env`, `global` and `exported` block comments and disable directives in `node`'s subtree. */
    findInlineComments: (node: SgNode): InlineComment[] => findInlineComments(node),

    // ── Packages a config names ──
    /** What node_modules says about a plugin, parser or shareable config (version, `eslint` peer, whether it takes ESLint 9). */
    installedPackage: (name: string, from = "."): InstalledPackage => installedPackage(name, from),

    // ── Edits ──
    /** Remove a legacy config: delete the file, or drop "eslintConfig" from package.json. */
    removeConfig: (config: LegacyConfig): CommitChange[] => {
      if (config.format !== "package.json") return [deleteFile(config.file)];
      const root = parse({ text: files.read(config.file), path: config.file }, { language: "json" }).root();
      const pair = root.findAll({ rule: { kind: "pair", has: { field: "key", regex: '^"eslintConfig"$' } } }).find((p) => p.ancestors()[1]?.kind() === "document");
      if (!pair) return [];
      return [remove(pair)];
    },
  };
}

export type Eslint8 = ReturnType<typeof eslint>;
export { dirOf, readText };
