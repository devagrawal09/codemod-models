import { symbols, type SgNode } from "codemod/ast-grep";

import { apiOf, isApi, languageOf } from "./bindings.ts";
import type { MajorTable } from "./versions.ts";

// ---- Records ----------------------------------------------------------------

/** A component's declaration. */
export interface Component {
  /** The declaration: `function_declaration`, `variable_declarator`, `class_declaration`, or the `export default` statement of an anonymous one. */
  node: SgNode;
  nameNode: SgNode | null;
  name: string | null;
  kind: "function" | "class";
  /** React wrappers around the function, outermost first. */
  wrappers: ("memo" | "forwardRef" | "lazy")[];
  /** The function or class itself, inside any wrappers. */
  functionNode: SgNode;
  /** The first parameter: an identifier or a destructuring pattern. */
  propsNode: SgNode | null;
  /** `forwardRef`'s second parameter. */
  refNode: SgNode | null;
  exported: boolean;
}

export interface CustomHook {
  node: SgNode;
  nameNode: SgNode;
  name: string;
  functionNode: SgNode;
  exported: boolean;
}

export interface HookCall {
  /** The call. */
  node: SgNode;
  name: string;
  /** React's own hook, rather than a custom one. */
  builtin: boolean;
  /** The component or custom hook the call is in. */
  ownerNode: SgNode | null;
}

export interface State {
  /** The `useState` / `useReducer` call. */
  node: SgNode;
  kind: "useState" | "useReducer";
  valueNode: SgNode | null;
  setterNode: SgNode | null;
  initialNode: SgNode | null;
  reducerNode: SgNode | null;
}

export interface Effect {
  node: SgNode;
  kind: "useEffect" | "useLayoutEffect" | "useInsertionEffect";
  callbackNode: SgNode | null;
  /** The dependency argument; null when there is none (runs after every render). */
  depsNode: SgNode | null;
  /** Each dependency's text; null when there is no dependency array literal. */
  deps: string[] | null;
  /** What the callback returns: the cleanup. */
  cleanupNode: SgNode | null;
}

export interface Memo {
  node: SgNode;
  kind: "useMemo" | "useCallback";
  callbackNode: SgNode | null;
  depsNode: SgNode | null;
  deps: string[] | null;
}

export interface Ref {
  node: SgNode;
  kind: "useRef" | "createRef";
  nameNode: SgNode | null;
  initialNode: SgNode | null;
}

export interface Context {
  /** The `createContext` call. */
  node: SgNode;
  nameNode: SgNode | null;
  name: string | null;
  defaultNode: SgNode | null;
}

export interface ContextUse {
  node: SgNode;
  /** `provider`: `<Ctx.Provider>` (and `<Ctx>` on 19); `consumer`: `<Ctx.Consumer>`. */
  kind: "useContext" | "use" | "provider" | "consumer";
  /** The expression naming the context: `Ctx`. */
  contextNode: SgNode;
  /** A provider's `value` expression. */
  valueNode: SgNode | null;
}

export interface Prop {
  /** The pattern entry (`a = 1`, `b: c`, `...rest`) or the first `props.name` read. */
  node: SgNode;
  name: string;
  /** The local name the prop is bound to, when destructured. */
  localNode: SgNode | null;
  defaultNode: SgNode | null;
  rest: boolean;
}

export interface Element {
  /** `jsx_element` or `jsx_self_closing_element`. */
  node: SgNode;
  /** The tag name in the opening tag. */
  nameNode: SgNode;
  name: string;
  /** The opening tag, or the self-closing element itself. */
  openingNode: SgNode;
  /** The closing tag's name; null for a self-closing element. */
  closingNameNode: SgNode | null;
}

export interface Attribute {
  /** `jsx_attribute`, or `jsx_expression` for a spread. */
  node: SgNode;
  /** Null for a spread. */
  name: string | null;
  nameNode: SgNode | null;
  /** The value: a string, `jsx_expression` or element; null for `<X flag />`. */
  valueNode: SgNode | null;
  spread: boolean;
}

// ---- Shared syntax -----------------------------------------------------------

const FUNCTION_KINDS = ["function_declaration", "function_expression", "function", "arrow_function"];
const JSX_KINDS = ["jsx_element", "jsx_self_closing_element"];

/**
 * Every node of these kinds inside `node`, in text order. A kind the file's
 * grammar doesn't have (JSX in a .ts file, `type_identifier` in JavaScript)
 * finds nothing instead of throwing.
 */
export function findKinds(node: SgNode, kinds: readonly string[]): SgNode[] {
  const found: SgNode[] = [];
  for (const kind of kinds) {
    try {
      found.push(...node.findAll({ rule: { kind } }));
    } catch {
      // Not a kind of this grammar.
    }
  }
  return kinds.length > 1 ? found.sort((a, b) => a.range().start.index - b.range().start.index) : found;
}
const COMPONENT_NAME = /^[A-Z]/;
const HOOK_NAME = /^use[A-Z0-9]|^use$/;

export function isFunction(node: SgNode | null | undefined): node is SgNode {
  return !!node && FUNCTION_KINDS.includes(String(node.kind()));
}

/** The callee's last name: `useState` for `useState(…)` and `React.useState(…)`. */
export function calleeName(call: SgNode): string | null {
  const callee = call.field("function");
  if (!callee) return null;
  if (callee.is("identifier")) return callee.text();
  if (callee.is("member_expression")) return callee.field("property")?.text() ?? null;
  return null;
}

export function args(call: SgNode): SgNode[] {
  return (call.field("arguments")?.children() ?? []).filter(
    (child) => child.isNamed() && !child.is("comment"),
  );
}

function namedChildren(node: SgNode | null | undefined): SgNode[] {
  return (node?.children() ?? []).filter((child) => child.isNamed() && !child.is("comment"));
}

function params(fn: SgNode): SgNode[] {
  const list = fn.field("parameters");
  if (!list) {
    const single = fn.field("parameter"); // x => ...
    return single ? [single] : [];
  }
  return namedChildren(list).map((p) =>
    p.is("required_parameter") || p.is("optional_parameter") ? (p.field("pattern") ?? p) : p,
  );
}

function isExported(node: SgNode): boolean {
  const parent = node.is("variable_declarator") ? node.parent()?.parent() : node.parent();
  return !!parent?.is("export_statement");
}

/** Unwraps `memo(forwardRef(fn))` into its wrappers and the function. */
function unwrap(value: SgNode | null): { wrappers: Component["wrappers"]; fn: SgNode | null } {
  const wrappers: Component["wrappers"] = [];
  let node = value;
  while (node?.is("call_expression")) {
    const ref = apiOf(node.field("function"));
    if (!ref || ref.module !== "react" || !["memo", "forwardRef", "lazy"].includes(ref.name)) break;
    wrappers.push(ref.name as Component["wrappers"][number]);
    if (ref.name === "lazy") return { wrappers, fn: args(node)[0] ?? null };
    node = args(node)[0] ?? null;
  }
  return { wrappers, fn: isFunction(node) ? node : null };
}

function rendersLikeAComponent(fn: SgNode): boolean {
  if (findKinds(fn, JSX_KINDS).length) return true;
  return fn
    .findAll({ rule: { kind: "call_expression" } })
    .some((call) => {
      const name = calleeName(call);
      return !!name && (HOOK_NAME.test(name) || name === "createElement") && !!apiOf(call.field("function"));
    });
}

function componentFrom(node: SgNode): Component | null {
  if (node.is("class_declaration") || node.is("class")) {
    const heritage = node.find({ rule: { kind: "class_heritage" } });
    const base = (heritage && findKinds(heritage, ["extends_clause"])[0]?.field("value")) ?? namedChildren(heritage)[0];
    const ref = apiOf(base?.is("call_expression") ? null : base);
    if (!ref || ref.module !== "react" || !["Component", "PureComponent"].includes(ref.name)) return null;
    const nameNode = node.field("name");
    return {
      node: node.is("class") ? (node.parent() ?? node) : node,
      nameNode,
      name: nameNode?.text() ?? null,
      kind: "class",
      wrappers: [],
      functionNode: node,
      propsNode: null,
      refNode: null,
      exported: isExported(node),
    };
  }

  let nameNode: SgNode | null = null;
  let value: SgNode | null = null;
  let declaration = node;
  if (node.is("function_declaration")) {
    nameNode = node.field("name");
    value = node;
  } else if (node.is("variable_declarator")) {
    nameNode = node.field("name");
    value = node.field("value");
  } else if (node.is("export_statement") && node.text().startsWith("export default")) {
    value = node.field("value") ?? node.field("declaration");
    if (value?.is("function_declaration") || value?.is("class_declaration")) return null; // named: found on its own
  } else {
    return null;
  }
  if (nameNode && (!nameNode.is("identifier") || !COMPONENT_NAME.test(nameNode.text()))) return null;
  if (value?.is("class")) return componentFrom(value) && { ...componentFrom(value)!, node: declaration };

  const { wrappers, fn } = unwrap(value);
  if (!fn) return wrappers.includes("lazy") ? lazyComponent(declaration, nameNode, wrappers, value!) : null;
  if (!wrappers.length && !rendersLikeAComponent(fn)) return null;
  const [props = null, ref = null] = params(fn);
  return {
    node: declaration,
    nameNode,
    name: nameNode?.text() ?? null,
    kind: "function",
    wrappers,
    functionNode: fn,
    propsNode: props,
    refNode: wrappers.includes("forwardRef") ? ref : null,
    exported: declaration.is("export_statement") || isExported(declaration),
  };
}

function lazyComponent(
  node: SgNode,
  nameNode: SgNode | null,
  wrappers: Component["wrappers"],
  value: SgNode,
): Component {
  return {
    node,
    nameNode,
    name: nameNode?.text() ?? null,
    kind: "function",
    wrappers,
    functionNode: value,
    propsNode: null,
    refNode: null,
    exported: isExported(node),
  };
}

// ---- Read helpers ------------------------------------------------------------

export function findComponents(node: SgNode): Component[] {
  const candidates = node.findAll({
    rule: {
      any: [
        { kind: "function_declaration" },
        { kind: "variable_declarator" },
        { kind: "class_declaration" },
        { kind: "export_statement" },
      ],
    },
  });
  if (["function_declaration", "variable_declarator", "class_declaration", "export_statement"].includes(String(node.kind()))) {
    candidates.unshift(node);
  }
  const found: Component[] = [];
  for (const candidate of candidates) {
    const component = componentFrom(candidate);
    if (component) found.push(component);
  }
  return found;
}

export function isComponent(node: SgNode): boolean {
  return componentFrom(node) !== null;
}

/** The component `node` is, or is inside (the innermost one). */
export function componentOf(node: SgNode): Component | null {
  for (const candidate of [node, ...node.ancestors()]) {
    const component = componentFrom(candidate);
    if (component) return component;
  }
  return null;
}

export function findCustomHooks(node: SgNode): CustomHook[] {
  const found: CustomHook[] = [];
  for (const candidate of node.findAll({
    rule: { any: [{ kind: "function_declaration" }, { kind: "variable_declarator" }] },
  })) {
    const nameNode = candidate.field("name");
    if (!nameNode?.is("identifier") || !HOOK_NAME.test(nameNode.text())) continue;
    const fn = candidate.is("function_declaration") ? candidate : candidate.field("value");
    if (!isFunction(fn)) continue;
    found.push({ node: candidate, nameNode, name: nameNode.text(), functionNode: fn, exported: isExported(candidate) });
  }
  return found;
}

/** The component or custom hook `node` is inside. */
function ownerOf(node: SgNode): SgNode | null {
  for (const ancestor of node.ancestors()) {
    if (componentFrom(ancestor)) return ancestor;
    const name = ancestor.field("name");
    if ((ancestor.is("function_declaration") || ancestor.is("variable_declarator")) && name && HOOK_NAME.test(name.text())) {
      return ancestor;
    }
  }
  return null;
}

export function findHookCalls(node: SgNode, table: MajorTable): HookCall[] {
  const found: HookCall[] = [];
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    const name = calleeName(call);
    if (!name || !HOOK_NAME.test(name)) continue;
    const ref = apiOf(call.field("function"));
    const builtin =
      !!ref &&
      ((ref.module === "react" && table.hooks.includes(ref.name)) ||
        (ref.module === "react-dom" && table.domHooks.includes(ref.name)));
    if (ref && !builtin) continue; // A React module export that isn't a hook on this major.
    found.push({ node: call, name: ref?.name ?? name, builtin, ownerNode: ownerOf(call) });
  }
  return found;
}

function hookCalls(node: SgNode, names: string[], module = "react"): { call: SgNode; name: string }[] {
  const found: { call: SgNode; name: string }[] = [];
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    const name = calleeName(call);
    if (!name || !names.includes(name)) continue;
    const ref = apiOf(call.field("function"));
    if (ref && ref.module === module && names.includes(ref.name)) found.push({ call, name: ref.name });
  }
  return found;
}

function declaratorOf(call: SgNode): SgNode | null {
  let parent = call.parent();
  while (parent?.is("as_expression") || parent?.is("satisfies_expression") || parent?.is("non_null_expression")) {
    parent = parent.parent();
  }
  return parent?.is("variable_declarator") ? parent : null;
}

export function findState(node: SgNode): State[] {
  return hookCalls(node, ["useState", "useReducer"]).map(({ call, name }) => {
    const pattern = declaratorOf(call)?.field("name");
    const [value = null, setter = null] = pattern?.is("array_pattern") ? namedChildren(pattern) : [];
    const [first = null, second = null] = args(call);
    return {
      node: call,
      kind: name as State["kind"],
      valueNode: value,
      setterNode: setter,
      initialNode: name === "useState" ? first : second,
      reducerNode: name === "useReducer" ? first : null,
    };
  });
}

function depsOf(node: SgNode | null): string[] | null {
  return node?.is("array") ? namedChildren(node).map((dep) => dep.text()) : null;
}

function returned(fn: SgNode | null): SgNode | null {
  if (!isFunction(fn)) return null;
  const body = fn.field("body");
  if (body && !body.is("statement_block")) return body;
  for (const statement of namedChildren(body)) {
    if (statement.is("return_statement")) return namedChildren(statement)[0] ?? null;
  }
  return null;
}

export function findEffects(node: SgNode): Effect[] {
  return hookCalls(node, ["useEffect", "useLayoutEffect", "useInsertionEffect"]).map(({ call, name }) => {
    const [callback = null, deps = null] = args(call);
    return {
      node: call,
      kind: name as Effect["kind"],
      callbackNode: callback,
      depsNode: deps,
      deps: depsOf(deps),
      cleanupNode: returned(callback),
    };
  });
}

export function findMemos(node: SgNode): Memo[] {
  return hookCalls(node, ["useMemo", "useCallback"]).map(({ call, name }) => {
    const [callback = null, deps = null] = args(call);
    return { node: call, kind: name as Memo["kind"], callbackNode: callback, depsNode: deps, deps: depsOf(deps) };
  });
}

export function findRefs(node: SgNode): Ref[] {
  return hookCalls(node, ["useRef", "createRef"]).map(({ call, name }) => ({
    node: call,
    kind: name as Ref["kind"],
    nameNode: declaratorOf(call)?.field("name") ?? null,
    initialNode: args(call)[0] ?? null,
  }));
}

export function findContexts(node: SgNode): Context[] {
  return hookCalls(node, ["createContext"]).map(({ call }) => {
    const nameNode = declaratorOf(call)?.field("name") ?? null;
    return { node: call, nameNode, name: nameNode?.text() ?? null, defaultNode: args(call)[0] ?? null };
  });
}

/** The `createContext` call a context expression names, in any file. */
export function contextOf(expr: SgNode): Context | null {
  const target = expr.is("member_expression") ? expr.field("object") : expr;
  if (!target?.is("identifier")) return null;
  const definition = symbols(languageOf(target)).definition.get(target)?.[0];
  if (!definition) return null;
  const declarator = definition.node.is("variable_declarator")
    ? definition.node
    : definition.node.ancestors().find((a) => a.is("variable_declarator"));
  return declarator ? (findContexts(declarator)[0] ?? null) : null;
}

export function findContextUses(node: SgNode, table: MajorTable): ContextUse[] {
  const uses: ContextUse[] = [];
  const reads = table.useReadsContext ? ["useContext", "use"] : ["useContext"];
  for (const { call, name } of hookCalls(node, reads)) {
    const context = args(call)[0];
    if (!context) continue;
    if (name === "use" && !contextOf(context)) continue; // use(promise)
    uses.push({ node: call, kind: name as "useContext" | "use", contextNode: context, valueNode: null });
  }
  for (const element of jsxElements(node)) {
    const tag = element.nameNode;
    if (tag.is("member_expression")) {
      const property = tag.field("property")?.text();
      const object = tag.field("object");
      if ((property === "Provider" || property === "Consumer") && object && contextOf(object)) {
        uses.push({
          node: element.node,
          kind: property === "Provider" ? "provider" : "consumer",
          contextNode: object,
          valueNode: property === "Provider" ? attributeValue(element, "value") : null,
        });
      }
    } else if (table.contextAsProvider && contextOf(tag)) {
      uses.push({ node: element.node, kind: "provider", contextNode: tag, valueNode: attributeValue(element, "value") });
    }
  }
  return uses.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

function attributeValue(element: Element, name: string): SgNode | null {
  const value = findAttributes(element.node).find((a) => a.name === name)?.valueNode ?? null;
  return value?.is("jsx_expression") ? (namedChildren(value)[0] ?? null) : value;
}

// ---- Props -------------------------------------------------------------------

/** The props a component reads: its destructured ones, or `props.name` reads. */
export function propsOf(component: Component): Prop[] {
  const props = component.propsNode;
  if (!props) return [];
  if (props.is("object_pattern")) return patternProps(props);
  if (!props.is("identifier")) return [];
  const seen = new Map<string, Prop>();
  const body = component.functionNode.field("body");
  for (const member of body?.findAll({ rule: { kind: "member_expression" } }) ?? []) {
    const object = member.field("object");
    const property = member.field("property");
    if (object?.text() !== props.text() || !property || seen.has(property.text())) continue;
    seen.set(property.text(), { node: member, name: property.text(), localNode: null, defaultNode: null, rest: false });
  }
  return [...seen.values()];
}

function patternProps(pattern: SgNode): Prop[] {
  const props: Prop[] = [];
  for (const entry of namedChildren(pattern)) {
    if (entry.is("shorthand_property_identifier_pattern")) {
      props.push({ node: entry, name: entry.text(), localNode: entry, defaultNode: null, rest: false });
    } else if (entry.is("object_assignment_pattern")) {
      const left = entry.field("left");
      props.push({
        node: entry,
        name: left?.text() ?? "",
        localNode: left,
        defaultNode: entry.field("right"),
        rest: false,
      });
    } else if (entry.is("pair_pattern")) {
      const value = entry.field("value");
      const local = value?.is("assignment_pattern") ? value.field("left") : value;
      props.push({
        node: entry,
        name: entry.field("key")?.text() ?? "",
        localNode: local ?? null,
        defaultNode: value?.is("assignment_pattern") ? value.field("right") : null,
        rest: false,
      });
    } else if (entry.is("rest_pattern")) {
      const local = namedChildren(entry)[0] ?? null;
      props.push({ node: entry, name: local?.text() ?? "", localNode: local, defaultNode: null, rest: true });
    }
  }
  return props;
}

// ---- JSX ----------------------------------------------------------------------

function elementOf(node: SgNode): Element | null {
  if (node.is("jsx_self_closing_element")) {
    const nameNode = node.field("name");
    return nameNode ? { node, nameNode, name: nameNode.text(), openingNode: node, closingNameNode: null } : null;
  }
  if (node.is("jsx_element")) {
    const opening = node.field("open_tag");
    const nameNode = opening?.field("name");
    if (!opening || !nameNode) return null;
    const closingNameNode = node.field("close_tag")?.field("name") ?? null;
    return { node, nameNode, name: nameNode.text(), openingNode: opening, closingNameNode };
  }
  return null;
}

function jsxElements(node: SgNode): Element[] {
  const found: Element[] = [];
  const self = elementOf(node);
  if (self) found.push(self);
  for (const candidate of findKinds(node, JSX_KINDS)) {
    const element = elementOf(candidate);
    if (element) found.push(element);
  }
  return found;
}

/** JSX elements whose tag is a component (a capitalized or dotted name), not an HTML tag. */
export function findElements(node: SgNode): Element[] {
  return jsxElements(node).filter((element) => !/^[a-z][\w-]*$/.test(element.name));
}

export function elementOfNode(node: SgNode): Element | null {
  return elementOf(node);
}

export function findAttributes(element: SgNode): Attribute[] {
  const record = elementOf(element);
  if (!record) return [];
  const attributes: Attribute[] = [];
  for (const child of namedChildren(record.openingNode)) {
    if (child.is("jsx_attribute")) {
      const [nameNode, valueNode = null] = namedChildren(child);
      attributes.push({ node: child, name: nameNode?.text() ?? null, nameNode: nameNode ?? null, valueNode, spread: false });
    } else if (child.is("jsx_expression") && child.text().startsWith("{...")) {
      attributes.push({ node: child, name: null, nameNode: null, valueNode: namedChildren(child)[0] ?? null, spread: true });
    }
  }
  return attributes;
}

/** The component an element's tag names, in any file of the workspace. */
export function declarationOf(element: SgNode): Component | null {
  const record = elementOf(element);
  if (!record) return null;
  const tag = record.nameNode;
  if (!tag.is("identifier")) return null;
  const definition = symbols(languageOf(tag)).definition.get(tag)?.[0];
  if (!definition) return null;
  for (const candidate of [definition.node, ...definition.node.ancestors()]) {
    const component = componentFrom(candidate);
    if (component) return component;
  }
  return null;
}

/** Every element that renders `component`, across the workspace. */
export function usagesOf(component: Component): Element[] {
  if (!component.nameNode) return [];
  const references = symbols(languageOf(component.nameNode)).references.get(component.nameNode) ?? [];
  const found: Element[] = [];
  for (const { node } of references) {
    const parent = node.parent();
    if (!parent) continue;
    if (parent.is("jsx_self_closing_element") || parent.is("jsx_opening_element")) {
      const element = elementOf(parent.is("jsx_opening_element") ? parent.parent()! : parent);
      if (element && element.nameNode.equals(node) && !found.some((f) => f.node.equals(element.node))) found.push(element);
    }
  }
  return found.sort(byPlace);
}

/** File, then position: references arrive in no fixed order across files. */
function byPlace(a: { node: SgNode }, b: { node: SgNode }): number {
  const files = a.node.getRoot().filename().localeCompare(b.node.getRoot().filename());
  return files || a.node.range().start.index - b.node.range().start.index;
}

/** References to `component` that are not JSX tags, imports or exports: places it is passed around as a value. */
export function valueUsesOf(component: Component): SgNode[] {
  if (!component.nameNode) return [];
  const references = symbols(languageOf(component.nameNode)).references.get(component.nameNode) ?? [];
  return references
    .map((edge) => edge.node)
    .filter((node) => {
      if (node.equals(component.nameNode!)) return false;
      // Cross-file references can be the import or export specifier itself.
      if (["import_specifier", "export_specifier", "namespace_import"].includes(String(node.kind()))) return false;
      const parent = node.parent();
      if (!parent) return false;
      return ![
        "jsx_self_closing_element",
        "jsx_opening_element",
        "jsx_closing_element",
        "import_specifier",
        "import_clause",
        "export_specifier",
        "export_statement",
        "namespace_import",
      ].includes(String(parent.kind()));
    });
}

export { isApi };
