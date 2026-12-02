// Component tests that mount Next.js's private router contexts (AppRouterContext, PathnameContext,
// SearchParamsContext from next/dist/shared/lib) to give next/navigation's hooks a router. After the
// migration those hooks read TanStack Router, so a test renders its UI under a router at the same URL
// instead (test-router.tsx, written beside the next/* stand-ins). Only the shapes whose behavior is
// known are converted: a router whose push and replace go to window.history and whose other methods
// do nothing, rendered with Testing Library's render(). Anything else (a vi.fn() router the test
// asserts on, a context read with useContext, a wrapper option) is flagged and the file left as is.
import { parse, type SgNode } from "codemod/ast-grep";

import type { Flag } from "./assets.ts";

/** Where the helper goes, under the support directory. */
export const TEST_ROUTER_FILE = "next/test-router.tsx";

const ROUTER_MODULE = /^next\/dist\/shared\/lib\/app-router-context(\.shared-runtime)?(\.js)?$/;
const HOOKS_MODULE = /^next\/dist\/shared\/lib\/hooks-client-context(\.shared-runtime)?(\.js)?$/;
/** Quick test of a file's text before parsing it. */
export const ROUTER_CONTEXT_IMPORT = /["']next\/dist\/shared\/lib\/(app-router-context|hooks-client-context)/;

type Context = "router" | "pathname" | "search";
const CONTEXTS: Record<string, { module: RegExp; context: Context }> = {
  AppRouterContext: { module: ROUTER_MODULE, context: "router" },
  PathnameContext: { module: HOOKS_MODULE, context: "pathname" },
  SearchParamsContext: { module: HOOKS_MODULE, context: "search" },
};

const FUNCTION_KINDS = ["arrow_function", "function_expression", "function", "function_declaration"];
const TEST_CALLBACK = /^((it|test)(\.(only|skip|todo|concurrent|sequential|fails|each|for|runIf|skipIf))*|beforeEach|beforeAll|afterEach|afterAll)$/;

class Unsupported extends Error {
  readonly node: SgNode;
  constructor(node: SgNode, why: string) {
    super(why);
    this.node = node;
  }
}

interface TextEdit {
  start: number;
  end: number;
  text: string;
}

/** jssg ranges count UTF-8 bytes; JavaScript strings count UTF-16 units. */
function indexer(text: string): (byte: number) => number {
  if (!/[^\x00-\x7f]/.test(text)) return (byte) => byte;
  const offsets: number[] = [];
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.codePointAt(i)!;
    offsets[bytes] = i;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    if (code >= 0x10000) i++;
  }
  offsets[bytes] = text.length;
  return (byte) => offsets[byte] ?? text.length;
}

const unquote = (node: SgNode | null | undefined) => node?.text().slice(1, -1);
const kindIn = (node: SgNode, kinds: readonly string[]) => kinds.includes(String(node.kind()));
/** An element's children other than its tags and the whitespace between them. */
const uiChildren = (element: SgNode) => element.children().filter((c) => !kindIn(c, ["jsx_opening_element", "jsx_closing_element"]) && !(c.kind() === "jsx_text" && !c.text().trim()));
const named = (node: SgNode) => node.children().filter((c) => c.isNamed() && c.kind() !== "comment");
const unwrap = (node: SgNode): SgNode => (node.kind() === "parenthesized_expression" ? unwrap(named(node)[0]!) : node);

/** The test's router: push and replace that go to window.history, and methods that do nothing. */
function checkRouter(value: SgNode): void {
  if (value.kind() !== "object") throw new Unsupported(value, "the router isn't an object literal, so the migration can't tell what it does");
  const methods = new Map<string, SgNode>();
  for (const member of named(value)) {
    if (member.kind() === "pair") methods.set(member.field("key")!.text(), unwrap(member.field("value")!));
    else if (member.kind() === "method_definition") methods.set(member.field("name")!.text(), member);
    else if (member.kind() === "shorthand_property_identifier") methods.set(member.text(), member);
    else throw new Unsupported(member, "the router has members the migration can't read");
  }
  for (const [name, fn] of methods) {
    if (name === "bfcacheId") continue;
    if (name === "push" || name === "replace") {
      if (!historyCall(fn, name === "push" ? "pushState" : "replaceState")) {
        throw new Unsupported(fn, `the router's ${name} isn't \`(href) => window.history.${name === "push" ? "pushState" : "replaceState"}(state, "", href)\`; a mock the test checks needs a hand-written router`);
      }
    } else if (["back", "forward", "refresh", "prefetch", "hmrRefresh"].includes(name)) {
      if (!noop(fn) && !historyCall(fn, name)) throw new Unsupported(fn, `the router's ${name} does something the migration can't carry over`);
    } else {
      throw new Unsupported(fn, `the router has a ${name} the migration doesn't know`);
    }
  }
  if (!methods.has("push") || !methods.has("replace")) throw new Unsupported(value, "the router has no push or replace that goes to window.history");
}

function body(fn: SgNode): SgNode | null {
  if (!kindIn(fn, [...FUNCTION_KINDS, "method_definition"])) return null;
  const block = fn.field("body");
  if (!block) return null;
  if (block.kind() !== "statement_block") return block;
  const statements = named(block);
  if (statements.length === 0) return block;
  if (statements.length === 1 && statements[0]!.kind() === "expression_statement") return named(statements[0]!)[0] ?? null;
  return null;
}

function noop(fn: SgNode): boolean {
  const b = body(fn);
  return Boolean(b && (b.kind() === "statement_block" || b.kind() === "undefined"));
}

/** `(href) => window.history.pushState(x, "", href)` (method `pushState`), or `() => window.history.back()`. */
function historyCall(fn: SgNode, method: string): boolean {
  const call = body(fn);
  if (!call || call.kind() !== "call_expression") return false;
  if (!/^(window\.)?history\.\w+$/.test(call.field("function")!.text()) || !call.field("function")!.text().endsWith(`.${method}`)) return false;
  const args = named(call.field("arguments")!);
  if (method === "pushState" || method === "replaceState") {
    const params = named(fn.field("parameters") ?? fn).filter((p) => p.kind() !== "type_annotation");
    const first = fn.field("parameter")?.text() ?? params[0]?.text().replace(/\s*[:?].*$/s, "");
    return args.length === 3 && Boolean(first) && args[2]!.text() === first;
  }
  return args.length === 0;
}

/** The value={...} expression of a provider element, the only attribute it may have. */
function providerValue(element: SgNode): SgNode {
  const open = element.field("open_tag") ?? element.children().find((c) => c.kind() === "jsx_opening_element")!;
  const attributes = open.children().filter((c) => c.kind() === "jsx_attribute" || c.kind() === "jsx_expression");
  const value = attributes.length === 1 && attributes[0]!.kind() === "jsx_attribute" && named(attributes[0]!)[0]?.text() === "value" ? named(attributes[0]!)[1] : undefined;
  // value="/items" or value={...}.
  const expression = value?.kind() === "jsx_expression" ? named(value)[0] : value?.kind() === "string" ? value : undefined;
  if (!expression) throw new Unsupported(element, "a router context provider takes only value={...} here");
  return unwrap(expression);
}

const tagName = (element: SgNode) => (element.field("open_tag") ?? element.children().find((c) => c.kind() === "jsx_opening_element"))?.field("name")?.text();

/** The content between an element's tags: its one element child as written, else a fragment of them all. */
function innerUi(element: SgNode, at: (byte: number) => number, text: string): string {
  const children = uiChildren(element);
  if (children.length === 1 && kindIn(children[0]!, ["jsx_element", "jsx_self_closing_element"])) return children[0]!.text();
  const open = element.field("open_tag") ?? element.children().find((c) => c.kind() === "jsx_opening_element")!;
  const close = element.field("close_tag") ?? element.children().find((c) => c.kind() === "jsx_closing_element")!;
  return `<>${text.slice(at(open.range().end.index), at(close.range().start.index))}</>`;
}

export interface RouterTestMigration {
  /** The new text; undefined when the file is left as it is. */
  text?: string;
  flagged: Flag[];
}

/**
 * A test file whose render() calls mount Next.js's router contexts, rendering under
 * `nextRouterTestUi` (imported from `helper`) instead. Null when the file doesn't import them.
 */
export function migrateRouterTest(path: string, text: string, helper: string): RouterTestMigration | null {
  if (!ROUTER_CONTEXT_IMPORT.test(text)) return null;
  const root = parse({ text, path, language: "tsx" }).root();
  try {
    return { text: convert(root, text, helper), flagged: [] };
  } catch (error) {
    if (!(error instanceof Unsupported)) throw error;
    return { flagged: [{ file: path, line: error.node.range().start.line + 1, why: `test mounts Next.js's router contexts and was left as it is: ${error.message}` }] };
  }
}

function convert(root: SgNode, text: string, helper: string): string | undefined {
  const at = indexer(text);
  const edits: TextEdit[] = [];
  const replaceNode = (node: SgNode, replacement: string) => edits.push({ start: at(node.range().start.index), end: at(node.range().end.index), text: replacement });
  const insert = (byte: number, insertion: string) => edits.push({ start: at(byte), end: at(byte), text: insertion });

  // Which local names stand for which context, through renamed and namespace imports.
  const providers = new Map<string, Context>();
  const imports: SgNode[] = [];
  const renderNames = new Set<string>();
  for (const statement of root.findAll({ rule: { kind: "import_statement" } })) {
    const source = unquote(statement.field("source"));
    if (!source) continue;
    if (source === "@testing-library/react") {
      for (const specifier of statement.findAll({ rule: { kind: "import_specifier" } })) {
        if (specifier.field("name")!.text() === "render") renderNames.add(specifier.field("alias")?.text() ?? "render");
      }
      const namespace = statement.find({ rule: { kind: "namespace_import" } });
      if (namespace) renderNames.add(`${named(namespace)[0]!.text()}.render`);
      continue;
    }
    if (!ROUTER_MODULE.test(source) && !HOOKS_MODULE.test(source)) continue;
    imports.push(statement);
    if (/^import\s+type\b/.test(statement.text())) throw new Unsupported(statement, "it imports Next.js's router types");
    const namespace = statement.find({ rule: { kind: "namespace_import" } });
    const specifiers = statement.findAll({ rule: { kind: "import_specifier" } });
    const clause = statement.find({ rule: { kind: "import_clause" } });
    if (clause && named(clause).some((c) => c.kind() === "identifier")) throw new Unsupported(statement, "it imports a default export from Next.js's internals");
    for (const [name, { module, context }] of Object.entries(CONTEXTS)) {
      if (namespace && module.test(source)) providers.set(`${named(namespace)[0]!.text()}.${name}`, context);
    }
    for (const specifier of specifiers) {
      const name = specifier.field("name")!.text();
      const known = CONTEXTS[name];
      if (!known || !known.module.test(source) || /^type\s/.test(specifier.text())) throw new Unsupported(specifier, `it imports ${name} from Next.js's internals`);
      providers.set(specifier.field("alias")?.text() ?? name, known.context);
    }
  }
  if (!imports.length) return undefined;

  // Every use of a context has to be a provider element; a useContext() or a Consumer is the test's own.
  const importIds = new Set(imports.flatMap((s) => s.findAll({ rule: { kind: "identifier" } }).map((n) => n.id())));
  const locals = new Set([...providers.keys()].map((name) => name.split(".")[0]!));
  for (const id of root.findAll({ rule: { kind: "identifier" } })) {
    if (!locals.has(id.text()) || importIds.has(id.id())) continue;
    const element = id.ancestors().find((a) => a.kind() === "jsx_opening_element" || a.kind() === "jsx_closing_element");
    const tag = element?.field("name");
    const inTag = tag && id.range().start.index >= tag.range().start.index && id.range().end.index <= tag.range().end.index;
    if (!inTag || !tag.text().endsWith(".Provider") || !providers.has(tag.text().slice(0, -".Provider".length))) {
      throw new Unsupported(id, `it uses ${id.text()} other than as a provider element`);
    }
  }

  const contextOf = (element: SgNode) => {
    const name = element.kind() === "jsx_element" ? tagName(element) : undefined;
    return name?.endsWith(".Provider") ? providers.get(name.slice(0, -".Provider".length)) : undefined;
  };
  const elements = root.findAll({ rule: { kind: "jsx_element" } }).filter((e) => contextOf(e));
  const outermost = elements.filter((e) => !e.ancestors().some((a) => a.kind() === "jsx_element" && contextOf(a)));
  if (!outermost.length) throw new Unsupported(imports[0]!, "it imports the contexts without rendering them");

  const asyncFunctions = new Map<number, SgNode>();
  for (const element of outermost) {
    // The chain of providers, outermost first, down to the test's own UI.
    const values = new Map<Context, SgNode>();
    let inner = element;
    for (;;) {
      const context = contextOf(inner)!;
      if (values.has(context)) throw new Unsupported(inner, "a context is provided twice");
      values.set(context, providerValue(inner));
      const children = uiChildren(inner);
      if (children.length === 1 && contextOf(children[0]!)) inner = children[0]!;
      else break;
    }
    if (inner.findAll({ rule: { kind: "jsx_element" } }).some((e) => e.id() !== inner.id() && contextOf(e))) throw new Unsupported(inner, "the contexts aren't provided one directly inside another");
    const pathname = values.get("pathname");
    if (!pathname) throw new Unsupported(element, "no PathnameContext gives the router its path");
    const router = values.get("router");
    if (router) checkRouter(router);

    // render(<AppRouterContext.Provider ...>) from Testing Library.
    let argument: SgNode = element;
    while (argument.parent()?.kind() === "parenthesized_expression") argument = argument.parent()!;
    const call = argument.parent()?.kind() === "arguments" ? argument.parent()!.parent() : null;
    if (!call || call.kind() !== "call_expression" || !renderNames.has(call.field("function")!.text()) || named(argument.parent()!)[0]?.id() !== argument.id()) {
      throw new Unsupported(element, "the contexts aren't the first argument of Testing Library's render()");
    }
    // A browser history when the test's router went to window.history, or the test reads window.location.
    const browser = Boolean(router) || /\bwindow\.(location|history)\b/.test(text);
    const search = values.get("search");
    // A JSX attribute string has no escapes: its text is the value.
    const expression = (node: SgNode) => (node.parent()?.kind() === "jsx_attribute" ? JSON.stringify(node.text().slice(1, -1)) : node.text());
    const options = [`pathname: ${expression(pathname)}`, ...(search ? [`search: ${expression(search)}`] : []), `history: ${JSON.stringify(browser ? "browser" : "memory")}`];
    replaceNode(element, `await nextRouterTestUi({ ${options.join(", ")} }, ${innerUi(inner, at, text)})`);
    makeAsync(call, root, asyncFunctions, insert, new Set());
  }
  for (const fn of asyncFunctions.values()) {
    if (!fn.text().startsWith("async")) insert(fn.range().start.index, "async ");
  }

  for (const statement of imports) {
    const start = statement.range().start.index;
    let end = statement.range().end.index;
    if (text.slice(at(end), at(end) + 1) === "\n") end++;
    edits.push({ start: at(start), end: at(end), text: "" });
  }
  const helperImport = `import { nextRouterTestUi } from ${JSON.stringify(helper)};`;
  const lastImport = root.findAll({ rule: { kind: "import_statement" } }).filter((s) => !imports.some((i) => i.id() === s.id())).at(-1);
  if (lastImport) insert(lastImport.range().end.index, `\n${helperImport}`);
  else insert(imports[0]!.range().start.index, `${helperImport}\n`);

  let out = text;
  for (const edit of edits.sort((a, b) => b.start - a.start || b.end - a.end)) out = out.slice(0, edit.start) + edit.text + out.slice(edit.end);
  return out;
}

/**
 * Makes the function around `node` async, and awaits each call of it when it's a helper of the
 * file, up to the tests that call it. A function the migration can't follow (exported, passed as a
 * value, a describe() body) leaves the file unconverted.
 */
function makeAsync(node: SgNode, root: SgNode, functions: Map<number, SgNode>, insert: (byte: number, text: string) => void, stack: Set<number>): void {
  const fn = node.ancestors().find((a) => kindIn(a, [...FUNCTION_KINDS, "method_definition"]));
  if (!fn || fn.kind() === "method_definition" || /^(async\s+)?function\s*\*/.test(fn.text())) throw new Unsupported(node, "render() isn't in a function the migration can make async");
  if (stack.has(fn.id())) throw new Unsupported(node, "render() is in a recursive helper");
  if (functions.has(fn.id())) return;
  functions.set(fn.id(), fn);
  if (fn.text().startsWith("async")) return;
  if (fn.field("return_type")) throw new Unsupported(fn, "the function around render() declares its return type, which an async function changes");
  const parent = fn.parent();
  if (parent?.kind() === "arguments") {
    let callee = parent.parent()?.field("function");
    while (callee?.kind() === "call_expression") callee = callee.field("function");
    if (callee && TEST_CALLBACK.test(callee.text())) return;
    throw new Unsupported(fn, `render() is in a callback of ${callee?.text() ?? "a call"}, which the migration can't make async`);
  }
  const nameNode = fn.kind() === "function_declaration" ? fn.field("name") : parent?.kind() === "variable_declarator" ? parent.field("name") : null;
  if (!nameNode || nameNode.kind() !== "identifier") throw new Unsupported(fn, "render() is in a function the migration can't follow to its callers");
  if (fn.ancestors().some((a) => a.kind() === "export_statement")) throw new Unsupported(fn, `${nameNode.text()} is exported, so its other callers can't be updated`);
  const name = nameNode.text();
  for (const id of root.findAll({ rule: { kind: "identifier", regex: `^${name}$` } })) {
    if (id.id() === nameNode.id()) continue;
    const call = id.parent();
    if (call?.kind() !== "call_expression" || call.field("function")?.id() !== id.id()) throw new Unsupported(id, `${name} is used other than called, so it can't become async`);
    const around = call.parent();
    if (around?.kind() !== "await_expression") {
      // `helper().container` reads the result: `(await helper()).container`.
      const wrap = around && kindIn(around, ["member_expression", "subscript_expression", "call_expression", "non_null_expression", "as_expression"]);
      insert(call.range().start.index, wrap ? "(await " : "await ");
      if (wrap) insert(call.range().end.index, ")");
    }
    stack.add(fn.id());
    makeAsync(call, root, functions, insert, stack);
    stack.delete(fn.id());
  }
}

/** The helper test files render under: Next.js's router contexts, as a TanStack Router at the same URL. */
export const testRouterText = `// Next.js's app router contexts for component tests, on TanStack Router. Written by the Next.js to
// TanStack Start codemod: a test that mounted Next.js's private AppRouterContext, PathnameContext and
// SearchParamsContext renders its UI under a router at the same URL instead, which next/navigation's
// hooks (./navigation.ts) read.
import type { ReactNode } from "react";
import { createBrowserHistory, createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider, type AnyRouter } from "@tanstack/react-router";

import { parseSearch, stringifySearch } from "../search";

export interface NextRouterTestOptions {
  /** What the test's PathnameContext provided. */
  pathname: string;
  /** What its SearchParamsContext provided. */
  search?: URLSearchParams | string | null;
  /**
   * "browser" navigates window.history, as a test router whose push and replace called
   * window.history did; "memory" keeps the URL in the router.
   */
  history?: "browser" | "memory";
}

let previous: AnyRouter | undefined;

/** \`ui\` under a loaded router at \`pathname\` and \`search\`: render the element this resolves to. */
export async function nextRouterTestUi({ pathname, search, history = "memory" }: NextRouterTestOptions, ui: ReactNode) {
  // A browser history patches window.history; the previous test's router lets go of it.
  previous?.history.destroy();
  const query = search === null || search === undefined ? "" : String(search).replace(/^\\?/, "");
  const href = \`\${pathname}\${query ? \`?\${query}\` : ""}\`;
  if (history === "browser") window.history.replaceState(window.history.state, "", \`\${href}\${window.location.hash}\`);
  const rootRoute = createRootRoute({ component: () => ui });
  // Any path matches, so the UI stays rendered wherever the test navigates.
  const routeTree = rootRoute.addChildren([createRoute({ getParentRoute: () => rootRoute, path: "$" })]);
  const router = createRouter({
    routeTree,
    history: history === "browser" ? createBrowserHistory() : createMemoryHistory({ initialEntries: [href] }),
    // Search params stay strings, as in the app's router.
    parseSearch,
    stringifySearch,
  });
  previous = router;
  await router.load();
  return <RouterProvider router={router} />;
}
`;
