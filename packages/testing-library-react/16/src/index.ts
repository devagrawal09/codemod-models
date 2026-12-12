// @codemod-models/testing-library-react-16: @testing-library/react 16 for jssg codemods.

import type { SgNode } from "codemod/ast-grep";
import type { CommitChange } from "codemod/workflow";
import { fileOf } from "./ast.ts";
import { bindingOf, DOM, exportOf, findImportsIn, isModule, JEST_DOM, REACT, USER_EVENT, type Import } from "./bindings.ts";
import {
  containerQueryText,
  ensureImportsIn,
  fireEventText,
  importText,
  queryText,
  renderText,
  userEventText,
  type ImportName,
  type ImportOptions,
  type QuerySpec,
} from "./edits.ts";
import { findEventsIn, findJestDomAssertionsIn, JEST_DOM_MATCHERS, type EventCall, type JestDomAssertion } from "./events.ts";
import {
  findCleanupsIn,
  findContainerQueriesIn,
  findQueriesIn,
  findRendersIn,
  findWithinIn,
  parseQueryName,
  QUERY_TYPES,
  VARIANTS,
  type ContainerQuery,
  type Query,
  type QueryType,
  type RenderCall,
  type RenderResult,
  type Variant,
} from "./queries.ts";
import { findTestIdElementsIn, jsxAttributes, roleOf, type TestIdElement } from "./roles.ts";
import { definitionOf, referencesOf } from "./scope.ts";
import { findProjects, projectOf, type Project } from "./version.ts";

export type {
  ContainerQuery,
  EventCall,
  Import,
  ImportName,
  ImportOptions,
  JestDomAssertion,
  Project,
  Query,
  QuerySpec,
  QueryType,
  RenderCall,
  RenderResult,
  TestIdElement,
  Variant,
};
export { DOM, JEST_DOM, JEST_DOM_MATCHERS, QUERY_TYPES, REACT, USER_EVENT, VARIANTS };

export interface TestingLibraryOptions {
  /**
   * Check that each file's project declares @testing-library/react 16 and
   * throw when it doesn't. Default true; false reads the file as 16 anyway.
   */
  checkVersion?: boolean;
}

/**
 * @testing-library/react 16's view of the target, for the step it is called
 * in. Every helper takes a node (or a path) and works on that file's
 * project: the nearest package declaring `@testing-library/react`. It throws
 * when that package declares another major, unless `{ checkVersion: false }`.
 */
export function testingLibrary(options: TestingLibraryOptions = {}) {
  for (const key of Object.keys(options)) if (key !== "checkVersion") throw new Error(`testing-library-react: unknown option ${key}`);
  const check = options.checkVersion !== false;
  const project = (node: SgNode | string): Project => projectOf(typeof node === "string" ? node : fileOf(node), check);
  const imports = (node: SgNode): Import[] => (project(node), findImportsIn(node));
  const renders = (node: SgNode): RenderCall[] => findRendersIn(node.getRoot().root(), imports(node));

  return {
    // ── Projects ──
    /** The packages declaring @testing-library/react 16, with `dom`, `user-event` and `jest-dom` ranges. */
    findProjects: (): Project[] => findProjects(check),
    projectOf: project,

    // ── Bindings ──
    /** Imports and requires of `@testing-library/react`, `/dom`, `/user-event` and `/jest-dom` (side-effect imports with name `""`). */
    findImports: imports,
    /** The binding an identifier refers to, or null. */
    bindingOf: (identifier: SgNode): Import | null => bindingOf(identifier, imports(identifier)),
    /** What an expression names: `{ module, name }`. */
    exportOf: (expression: SgNode): { module: string; name: string } | null => exportOf(expression, imports(expression)),
    /** Whether a module specifier is one this model reads. */
    isModule,
    /** Whether the file imports jest-dom's matchers (any entry point). */
    importsJestDom: (node: SgNode): boolean => imports(node).some((i) => i.module === JEST_DOM || i.module.startsWith(`${JEST_DOM}/`)),
    definitionOf,
    referencesOf: (declaration: SgNode, within?: SgNode): SgNode[] => referencesOf(declaration, within),

    // ── Renders and queries ──
    /** `render(...)` calls with their element, options and result binding. */
    findRenders: renders,
    /** Queries through `screen`, a render result, `within(...)`, or the DOM library's container-first functions. */
    findQueries: (node: SgNode): Query[] => findQueriesIn(node, imports(node), renders(node)),
    /** `container.querySelector(...)` and friends on a render result. */
    findContainerQueries: (node: SgNode): ContainerQuery[] => findContainerQueriesIn(node, renders(node)),
    findWithin: (node: SgNode): SgNode[] => findWithinIn(node, imports(node)),
    findCleanups: (node: SgNode): SgNode[] => findCleanupsIn(node, imports(node)),
    /** `getByRole` to `{ variant: "get", by: "Role" }`. */
    parseQueryName,

    // ── Events and matchers ──
    /** `fireEvent` and user-event calls (direct or through `userEvent.setup()`). */
    findEvents: (node: SgNode): EventCall[] => findEventsIn(node, imports(node)),
    /** jest-dom matcher calls. */
    findJestDomAssertions: (node: SgNode): JestDomAssertion[] => (project(node), findJestDomAssertionsIn(node)),

    // ── Roles ──
    /** The role `*ByRole` matches an element by. */
    roleOf,
    /** A JSX opening element's literal attributes. */
    jsxAttributes,
    /** DOM elements in JSX with a literal `data-testid`, and their role and plain name. */
    findTestIdElements: (node: SgNode): TestIdElement[] => findTestIdElementsIn(node),

    // ── Edits and builders ──
    /** Import names (ESM into an existing import, else a new statement; or a `require`). */
    ensureImports: (node: SgNode, names: ImportName[], options: ImportOptions = {}): CommitChange[] => (project(node), ensureImportsIn(node, names, options)),
    importText,
    renderText,
    queryText,
    fireEventText,
    userEventText,
    containerQueryText,
  };
}

export type TestingLibraryReact16 = ReturnType<typeof testingLibrary>;
