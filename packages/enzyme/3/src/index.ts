// @codemod-models/enzyme-3: Enzyme 3 for jssg codemods.

import type { SgNode } from "codemod/ast-grep";
import type { CommitChange } from "codemod/workflow";
import { fileOf } from "./ast.ts";
import { bindingOf, exportOf, EXPORTS, findImportsIn, findOpaqueBindingsIn, MODULE, RENDERERS, type Import, type OpaqueBinding } from "./bindings.ts";
import { findAdapterImportsIn, findConfigureCallsIn, type AdapterImport, type ConfigureCall } from "./config.ts";
import { removeBindingsIn, removeConfigureIn } from "./edits.ts";
import { definitionOf, referencesOf } from "./scope.ts";
import { isHostTypeOnly, parseSelector, parseSelectorText, type AttributeSelector, type CompoundSelector, type Selector } from "./selectors.ts";
import { ADAPTER_PACKAGE, COMPANION_PACKAGES, findProjects, projectOf, type Adapter, type Project } from "./version.ts";
import {
  chainFrom,
  elementFacts,
  findRendersIn,
  findWrapperUsesIn,
  METHODS,
  SELECTOR_METHODS,
  type ElementFacts,
  type MethodCategory,
  type RenderApi,
  type RenderCall,
  type WrapperBinding,
  type WrapperStep,
  type WrapperUse,
} from "./wrappers.ts";

export type {
  Adapter,
  AdapterImport,
  AttributeSelector,
  CompoundSelector,
  ConfigureCall,
  ElementFacts,
  Import,
  MethodCategory,
  OpaqueBinding,
  Project,
  RenderApi,
  RenderCall,
  Selector,
  WrapperBinding,
  WrapperStep,
  WrapperUse,
};
export { ADAPTER_PACKAGE, COMPANION_PACKAGES, EXPORTS, METHODS, MODULE, RENDERERS, SELECTOR_METHODS };

export interface EnzymeOptions {
  /**
   * Check that each file's project declares Enzyme 3 and throw when it
   * doesn't. Default true; false reads the file as Enzyme 3 anyway.
   */
  checkVersion?: boolean;
}

/** Wrapper calls that reach into a component's implementation rather than its output. */
export interface ImplementationUse {
  use: WrapperUse;
  step: WrapperStep;
  /** The render the wrapper came from. */
  render: RenderCall | null;
}

/**
 * Enzyme 3's view of the target, for the step it is called in. Every helper
 * takes a node (or a path) and works on that file's project: the nearest
 * package declaring `enzyme`. It throws when that package declares another
 * major, unless `{ checkVersion: false }`.
 */
export function enzyme(options: EnzymeOptions = {}) {
  for (const key of Object.keys(options)) if (key !== "checkVersion") throw new Error(`enzyme: unknown option ${key}`);
  const check = options.checkVersion !== false;
  const project = (node: SgNode | string): Project => projectOf(typeof node === "string" ? node : fileOf(node), check);
  const imports = (node: SgNode): Import[] => (project(node), findImportsIn(node));
  const renders = (node: SgNode): RenderCall[] => findRendersIn(node, imports(node));

  return {
    // ── Projects ──
    /** The packages in the target declaring Enzyme 3 (any major, with `checkVersion: false`), with their adapters. */
    findProjects: (): Project[] => findProjects(check),
    /** The project `node`'s file is in. */
    projectOf: project,

    // ── Bindings ──
    /** The import and require bindings of `enzyme` in `node`'s file. */
    findImports: imports,
    /** Re-exports, dynamic imports and other `require("enzyme")` the model can't follow by name. */
    findOpaqueBindings: (node: SgNode): OpaqueBinding[] => (project(node), findOpaqueBindingsIn(node)),
    /** The Enzyme binding an identifier refers to, or null. */
    bindingOf: (identifier: SgNode): Import | null => bindingOf(identifier, imports(identifier)),
    /** The Enzyme export an expression names (`mount`, `Enzyme.shallow`), or null. */
    exportOf: (expression: SgNode): string | null => exportOf(expression, imports(expression)),
    /** The identifier declaring what `identifier` refers to in its file, or null for a global. */
    definitionOf,
    /** The references to the binding an identifier declares. */
    referencesOf: (declaration: SgNode, within?: SgNode): SgNode[] => referencesOf(declaration, within),

    // ── Adapter setup ──
    /** Imports and requires of adapter packages (`enzyme-adapter-react-16`, `@wojtekmaj/enzyme-adapter-react-17`). */
    findAdapterImports: (node: SgNode): AdapterImport[] => (project(node), findAdapterImportsIn(node)),
    /** `configure(...)` calls, with their adapter. */
    findConfigureCalls: (node: SgNode): ConfigureCall[] => findConfigureCallsIn(node, imports(node), findAdapterImportsIn(node)),
    /** Whether `node`'s file sets Enzyme up and does nothing else with it: `configure` calls and adapter imports, no renders. */
    isSetupFile: (node: SgNode): boolean => {
      const own = imports(node);
      const root = node.getRoot().root();
      return findConfigureCallsIn(root, own, findAdapterImportsIn(root)).length > 0 && findRendersIn(root, own).length === 0;
    },

    // ── Renders and wrappers ──
    /** `mount`, `shallow` and `render` calls with their element, options and wrapper variable. */
    findRenders: renders,
    /** Every use of a render's wrapper variable in `node`'s subtree, with its chain of steps. */
    findWrapperUses: (node: SgNode): WrapperUse[] => findWrapperUsesIn(renders(node.getRoot().root()), node),
    /** The chain of wrapper steps that follows an expression: `x.find('p').text()`. */
    chainFrom,
    /** Wrapper steps that reach into implementation: `state`, `setState`, `instance`, `context`, `setContext`. */
    findImplementationUses: (node: SgNode): ImplementationUse[] => {
      const all = renders(node.getRoot().root());
      return findWrapperUsesIn(all, node).flatMap((use) =>
        use.steps.filter((s) => s.category === "implementation").map((step) => ({ use, step, render: use.render === null ? null : all[use.render] })),
      );
    },
    /** A JSX element's facts. */
    elementFacts,

    // ── Selectors ──
    /** A selector argument, parsed: CSS (with display names and prop-valued attributes), component, props object. */
    parseSelector,
    /** A selector string, parsed. */
    parseSelectorText: (text: string, node: SgNode): Selector => parseSelectorText(text, node),
    /** Whether every compound of a CSS selector names a host type. */
    isHostTypeOnly,

    // ── Edits ──
    /** Drop bindings (all from one statement) from their import or require; the statement when nothing is left. */
    removeBindings: (bindings: Import[]): CommitChange[] => removeBindingsIn(bindings),
    /** Remove a `configure(...)` statement. */
    removeConfigure: (call: ConfigureCall): CommitChange[] => removeConfigureIn(call),
  };
}

export type Enzyme3 = ReturnType<typeof enzyme>;
