// Vue 3 components and their options (the Options API).

import type { SgNode } from "codemod/ast-grep";

import {
  apiOf,
  entriesOf,
  findCallsTo,
  functionOf,
  isAppExpression,
  keyName,
  namedChildren,
  returnedObject,
  strip,
  thisOwner,
  unquote,
  valueOf,
} from "./bindings.ts";
import { blockOf, fileRootOf, isSfcRoot, scriptRoots } from "./sfc.ts";
import { findDirectives, findInterpolations } from "./template.ts";

export type ComponentKind =
  /** `export default {...}` (or `defineComponent({...})`) in a .vue file. */
  | "sfc"
  /** `defineComponent({...})` outside a .vue file's default export. */
  | "define"
  /** `app.component("name", {...})`. */
  | "global"
  /** An object in another component's `components` option. */
  | "inline";

export interface Component {
  /** The options object. */
  node: SgNode;
  kind: ComponentKind;
  /** The `name` option, or the name it is registered under. */
  name: string | null;
  nameNode: SgNode | null;
  /** The call that wraps the object (`defineComponent(...)`, `app.component(...)`), or null. */
  wrapperNode: SgNode | null;
}

/** Every component defined in `root`'s file (or a .vue file's scripts), in source order. */
export function findComponents(root: SgNode): Component[] {
  const found: Component[] = [];
  const seen = new Set<number>();
  const add = (component: Component) => {
    if (seen.has(component.node.id())) return;
    seen.add(component.node.id());
    found.push(component);
  };
  root = blockOf(root)?.owner ?? root;
  const isSfc = isSfcRoot(root.getRoot().root());
  for (const program of scriptRoots(root)) {
    if (isSfc) {
      const exported = program.children().find((c) => c.is("export_statement") && c.text().startsWith("export default"));
      const value = exported ? strip(exported.field("value") ?? namedChildren(exported).at(-1)) : null;
      const unwrapped = unwrapDefinition(value);
      if (unwrapped) {
        add({ node: unwrapped.object, kind: "sfc", ...nameOptionOf(unwrapped.object), wrapperNode: unwrapped.wrapper });
      }
    }
    for (const call of findCallsTo(program, ["defineComponent"])) {
      const object = strip(namedChildren(call.field("arguments"))[0]);
      if (!object?.is("object")) continue;
      add({ node: object, kind: "define", ...nameOptionOf(object), wrapperNode: call });
    }
    for (const call of program.findAll({ rule: { kind: "call_expression" } })) {
      const callee = strip(call.field("function"));
      if (!callee?.is("member_expression") || callee.field("property")?.text() !== "component") continue;
      if (!isAppExpression(callee.field("object"))) continue;
      const [nameArg, definition] = namedChildren(call.field("arguments"));
      const unwrapped = unwrapDefinition(strip(definition));
      if (!unwrapped) continue;
      const own = nameOptionOf(unwrapped.object);
      add({
        node: unwrapped.object,
        kind: "global",
        name: own.name ?? (nameArg?.is("string") ? unquote(nameArg.text()) : null),
        nameNode: own.nameNode ?? nameArg ?? null,
        wrapperNode: call,
      });
    }
  }
  // Inline definitions in `components` options.
  for (const component of [...found]) {
    for (const local of findLocalComponents(component)) {
      if (local.definitionNode) {
        add({ node: local.definitionNode, kind: "inline", name: local.name, nameNode: local.nameNode, wrapperNode: null });
      }
    }
  }
  return found.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

/** `{...}`, `defineComponent({...})`: the object and its wrapper. */
function unwrapDefinition(value: SgNode | null): { object: SgNode; wrapper: SgNode | null } | null {
  if (!value) return null;
  if (value.is("object")) return { object: value, wrapper: null };
  if (value.is("call_expression")) {
    const api = apiOf(value.field("function"));
    if (api !== "defineComponent") return null;
    const object = strip(namedChildren(value.field("arguments"))[0]);
    return object?.is("object") ? { object, wrapper: value } : null;
  }
  return null;
}

function nameOptionOf(object: SgNode): { name: string | null; nameNode: SgNode | null } {
  const pair = entriesOf(object).find((e) => e.is("pair") && keyName(e) === "name");
  const value = pair?.field("value") ?? null;
  return { name: value?.is("string") ? unquote(value.text()) : null, nameNode: value };
}

/** The component `node` is part of (its options object, or a node inside it), or null. */
export function componentOf(node: SgNode): Component | null {
  const components = findComponents(node);
  const block = blockOf(node)?.id;
  let best: Component | null = null;
  for (const component of components) {
    if (blockOf(component.node)?.id !== block) continue;
    const r = component.node.range();
    const n = node.range();
    if (r.start.index <= n.start.index && n.end.index <= r.end.index) {
      if (!best || best.node.range().start.index <= r.start.index) best = component;
    }
  }
  return best;
}

// ---------------------------------------------------------------- options

export interface ComponentOption {
  /** The entry: a pair, a method or a shorthand property. */
  node: SgNode;
  name: string;
  /** The value (for a method, the method itself). */
  valueNode: SgNode | null;
}

/** The component's options in order (spreads left out). */
export function findOptions(component: Component): ComponentOption[] {
  return entriesOf(component.node).map((entry) => ({ node: entry, name: keyName(entry) ?? "", valueNode: valueOf(entry) }));
}

/** One option by name, or null. */
export function optionOf(component: Component, name: string): ComponentOption | null {
  return findOptions(component).find((o) => o.name === name) ?? null;
}

export interface Prop {
  /** The array item or object entry. */
  node: SgNode;
  name: string;
  nameNode: SgNode;
  /** `String`, `[String, Number]`, or null. */
  typeNode: SgNode | null;
  required: boolean;
  defaultNode: SgNode | null;
  validatorNode: SgNode | null;
}

/** The component's props, from the array or object form. */
export function findProps(component: Component): Prop[] {
  const option = optionOf(component, "props");
  const value = strip(option?.valueNode);
  if (!value) return [];
  if (value.is("array")) {
    return namedChildren(value)
      .filter((item) => item.is("string"))
      .map((item) => ({ node: item, name: unquote(item.text()), nameNode: item, typeNode: null, required: false, defaultNode: null, validatorNode: null }));
  }
  return entriesOf(value).map((entry) => {
    const definition = strip(valueOf(entry));
    const nameNode = entry.field("key") ?? entry;
    if (definition?.is("object")) {
      const field = (name: string) => {
        const found = entriesOf(definition).find((e) => keyName(e) === name);
        return found ? valueOf(found) : null;
      };
      return {
        node: entry,
        name: keyName(entry) ?? "",
        nameNode,
        typeNode: field("type"),
        required: field("required")?.text() === "true",
        defaultNode: field("default"),
        validatorNode: field("validator"),
      };
    }
    return { node: entry, name: keyName(entry) ?? "", nameNode, typeNode: definition, required: false, defaultNode: null, validatorNode: null };
  });
}

export interface Member {
  /** The entry in its option (a data key, a computed, a method). */
  node: SgNode;
  name: string;
  valueNode: SgNode | null;
}

/** The keys `data` returns (from a function returning one object, or an object). */
export function findData(component: Component): Member[] {
  const option = optionOf(component, "data");
  if (!option) return [];
  const value = strip(option.valueNode);
  const object = value?.is("object") ? value : returnedObject(functionOf(option.valueNode));
  return entriesOf(object).map((e) => ({ node: e, name: keyName(e) ?? "", valueNode: valueOf(e) }));
}

/** Members of an object-valued option (`computed`, `methods`, `filters`, `directives`, `components`). */
export function findMembers(component: Component, option: string): Member[] {
  const value = strip(optionOf(component, option)?.valueNode);
  return entriesOf(value?.is("object") ? value : null).map((e) => ({ node: e, name: keyName(e) ?? "", valueNode: valueOf(e) }));
}

export function findComputed(component: Component): Member[] {
  return findMembers(component, "computed");
}

export function findMethods(component: Component): Member[] {
  return findMembers(component, "methods");
}

export interface Watcher {
  /** The entry in `watch`, or the `this.$watch(...)` call. */
  node: SgNode;
  /** What is watched: `"a.b"`, or the source function's text. */
  source: string;
  /** The handler (a function, a method name string, an object or an array of them). */
  handlerNode: SgNode | null;
  deep: boolean;
  immediate: boolean;
}

/** The `watch` option's watchers and `this.$watch(...)` calls. */
export function findWatchers(component: Component): Watcher[] {
  const watchers: Watcher[] = findMembers(component, "watch").map((m) => {
    const value = strip(m.valueNode);
    const flag = (name: string) =>
      value?.is("object") ? entriesOf(value).some((e) => keyName(e) === name && valueOf(e)?.text() === "true") : false;
    return { node: m.node, source: m.name, handlerNode: m.valueNode, deep: flag("deep"), immediate: flag("immediate") };
  });
  for (const use of findInstanceUses(component, "$watch")) {
    const call = use.node.parent();
    if (!call?.is("call_expression")) continue;
    const [source, handler, options] = namedChildren(call.field("arguments"));
    const flag = (name: string) => (options?.is("object") ? entriesOf(options).some((e) => keyName(e) === name && valueOf(e)?.text() === "true") : false);
    watchers.push({ node: call, source: source?.is("string") ? unquote(source.text()) : (source?.text() ?? ""), handlerNode: handler ?? null, deep: flag("deep"), immediate: flag("immediate") });
  }
  return watchers;
}

/** Vue 3's lifecycle hooks. */
export const LIFECYCLE_HOOKS = [
  "beforeCreate",
  "created",
  "beforeMount",
  "mounted",
  "beforeUpdate",
  "updated",
  "activated",
  "deactivated",
  "beforeUnmount",
  "unmounted",
  "errorCaptured",
  "renderTracked",
  "renderTriggered",
  "serverPrefetch",
] as const;

export interface LifecycleHook {
  node: SgNode;
  name: (typeof LIFECYCLE_HOOKS)[number];
  /** The hook's function (or array of functions). */
  valueNode: SgNode | null;
}

export function findLifecycleHooks(component: Component): LifecycleHook[] {
  return findOptions(component)
    .filter((o) => (LIFECYCLE_HOOKS as readonly string[]).includes(o.name))
    .map((o) => ({ node: o.node, name: o.name as LifecycleHook["name"], valueNode: o.valueNode }));
}

export interface LocalComponent {
  /** The entry in `components`. */
  node: SgNode;
  /** The name it is registered under. */
  name: string;
  nameNode: SgNode | null;
  /** The value: an identifier, an `() => import(...)` loader, an object. */
  valueNode: SgNode | null;
  /** The module it is imported from (an import or a dynamic import), or null. */
  source: string | null;
  /** Whether the value loads the component asynchronously. */
  async: boolean;
  /** An inline options object, or null. */
  definitionNode: SgNode | null;
}

/** The `components` option's registrations. */
export function findLocalComponents(component: Component): LocalComponent[] {
  return findMembers(component, "components").map((m) => {
    const value = strip(m.valueNode);
    let source: string | null = null;
    let isAsync = false;
    if (value?.is("identifier") || value?.is("shorthand_property_identifier")) source = importSourceOf(value, value.text());
    else if (value?.is("arrow_function") || value?.is("function_expression")) {
      const dynamic = value.find({ rule: { kind: "call_expression", has: { kind: "import" } } });
      if (dynamic) {
        isAsync = true;
        const arg = namedChildren(dynamic.field("arguments"))[0];
        source = arg?.is("string") ? unquote(arg.text()) : null;
      }
    }
    return {
      node: m.node,
      name: m.name,
      nameNode: m.node.field("key") ?? (m.node.is("shorthand_property_identifier") ? m.node : null),
      valueNode: m.valueNode,
      source,
      async: isAsync,
      definitionNode: value?.is("object") ? value : null,
    };
  });
}

/** The module a local name is imported from in its script, or null. */
export function importSourceOf(node: SgNode, name: string): string | null {
  const program = node.getRoot().root();
  for (const statement of program.children()) {
    if (!statement.is("import_statement")) continue;
    const clause = statement.children().find((c) => c.is("import_clause"));
    const locals = clause?.findAll({ rule: { kind: "identifier" } }).map((i) => i.text()) ?? [];
    if (locals.includes(name)) return unquote(statement.field("source")?.text() ?? "");
  }
  return null;
}

export interface EmitCall {
  /** The `this.$emit(...)` call, or setup's `emit(...)`. */
  node: SgNode;
  /** The event name when it is a string literal, else null. */
  event: string | null;
  eventNode: SgNode | null;
  argNodes: SgNode[];
}

/** `this.$emit(...)` calls in the component, and `emit(...)` through setup's context. */
export function findEmitCalls(component: Component): EmitCall[] {
  const calls = findInstanceUses(component, "$emit")
    .map((use) => use.node.parent())
    .filter((call): call is SgNode => !!call?.is("call_expression"));
  // setup(props, { emit }) and setup(props, ctx): emit(...) and ctx.emit(...).
  const setup = functionOf(optionOf(component, "setup")?.valueNode ?? null);
  const context = setup ? namedChildren(setup.field("parameters"))[1] : null;
  const pattern = context?.is("required_parameter") || context?.is("optional_parameter") ? (context.field("pattern") ?? context) : context;
  if (setup && pattern) {
    let emitName: string | null = null;
    let ctxName: string | null = null;
    if (pattern.is("identifier")) ctxName = pattern.text();
    else if (pattern.is("object_pattern")) {
      for (const p of namedChildren(pattern)) {
        if (p.is("shorthand_property_identifier_pattern") && p.text() === "emit") emitName = "emit";
        if (p.is("pair_pattern") && p.field("key")?.text() === "emit") emitName = p.field("value")?.text() ?? null;
      }
    }
    for (const call of setup.findAll({ rule: { kind: "call_expression" } })) {
      const fn = strip(call.field("function"));
      if (emitName && fn?.is("identifier") && fn.text() === emitName) calls.push(call);
      if (ctxName && fn?.is("member_expression") && fn.field("object")?.text() === ctxName && fn.field("property")?.text() === "emit") calls.push(call);
    }
  }
  return calls
    .sort((a, b) => a.range().start.index - b.range().start.index)
    .concat(templateEmitCalls(component))
    .map((call) => {
      const [eventNode, ...argNodes] = namedChildren(call.field("arguments"));
      return { node: call, event: eventNode?.is("string") ? unquote(eventNode.text()) : null, eventNode: eventNode ?? null, argNodes };
    });
}

/** `$emit(...)` in the template of the .vue file whose script `component` is. */
function templateEmitCalls(component: Component): SgNode[] {
  if (component.kind !== "sfc") return [];
  const root = fileRootOf(component.node);
  const expressions = [...findDirectives(root).map((d) => d.node), ...findInterpolations(root).map((i) => i.node)];
  return expressions
    .filter((node): node is SgNode => !!node)
    .flatMap((node) => node.findAll({ rule: { kind: "call_expression" } }))
    .filter((call) => {
      const fn = strip(call.field("function"));
      return !!fn?.is("identifier") && fn.text() === "$emit";
    });
}

export interface InstanceUse {
  /** The `this.$x` member expression. */
  node: SgNode;
  /** `$emit`, `$listeners`, `$set`... */
  name: string;
}

/**
 * Uses of the instance's `$` members (`this.$emit`, `this.$listeners`,
 * `this.$set`, `this.$on`) in the component's functions, including through a
 * `const vm = this` alias. `name` narrows to one member.
 */
export function findInstanceUses(component: Component, name?: string): InstanceUse[] {
  const uses: InstanceUse[] = [];
  const owners = new Set(componentFunctions(component).map((f) => f.id()));
  for (const member of component.node.findAll({ rule: { kind: "member_expression" } })) {
    const property = member.field("property")?.text() ?? "";
    if (!property.startsWith("$")) continue;
    if (name && property !== name) continue;
    const object = strip(member.field("object"));
    if (!object) continue;
    if (object.is("this")) {
      const owner = thisOwner(member);
      if (owner && owners.has(owner.id())) uses.push({ node: member, name: property });
    } else if (object.is("identifier") && isThisAlias(object)) uses.push({ node: member, name: property });
  }
  return uses;
}

/** The functions directly in the component's options whose `this` is the instance. */
function componentFunctions(component: Component): SgNode[] {
  const out: SgNode[] = [];
  const visit = (value: SgNode | null) => {
    const node = strip(value);
    if (!node) return;
    const fn = functionOf(node);
    if (fn) out.push(fn);
    else if (node.is("object")) for (const entry of entriesOf(node)) visit(valueOf(entry));
    else if (node.is("array")) for (const item of namedChildren(node)) visit(item);
  };
  for (const option of findOptions(component)) visit(option.valueNode);
  return out;
}

function isThisAlias(identifier: SgNode): boolean {
  const name = identifier.text();
  const fn = thisOwner(identifier);
  const scope = fn ?? identifier.getRoot().root();
  return scope
    .findAll({ rule: { kind: "variable_declarator" } })
    .some((d) => d.field("name")?.text() === name && strip(d.field("value"))?.is("this"));
}

export interface EmitDeclaration {
  /** The array item or object entry. */
  node: SgNode;
  event: string;
  /** The validator, in the object form, or null. */
  validatorNode: SgNode | null;
}

/** The events the `emits` option declares, array or object form. */
export function findEmits(component: Component): EmitDeclaration[] {
  const value = strip(optionOf(component, "emits")?.valueNode);
  if (!value) return [];
  if (value.is("array")) {
    return namedChildren(value).filter((i) => i.is("string")).map((i) => ({ node: i, event: unquote(i.text()), validatorNode: null }));
  }
  return entriesOf(value).map((e) => {
    const v = strip(valueOf(e));
    return { node: e, event: keyName(e) ?? "", validatorNode: v && !v.is("null") ? v : null };
  });
}

/** The component's `v-model` props: `modelValue` and `update:x` pairs it declares. */
export function findModels(component: Component): { prop: string; event: string }[] {
  const props = new Set(findProps(component).map((p) => p.name));
  return findEmits(component)
    .filter((e) => e.event.startsWith("update:") && props.has(e.event.slice(7)))
    .map((e) => ({ prop: e.event.slice(7), event: e.event }));
}

export interface RenderFunction {
  /** The `render` option's function. */
  node: SgNode;
  /** The `h` (createElement) parameter, or null. */
  hNode: SgNode | null;
  /** Calls to `h(...)` in it. */
  calls: SgNode[];
}

/** The component's `render` function, or null. */
export function renderOf(component: Component): RenderFunction | null {
  const option = optionOf(component, "render");
  const fn = functionOf(option?.valueNode ?? null);
  if (!fn) return null;
  const params = fn.field("parameters") ?? fn.field("parameter");
  const first = params?.is("identifier") ? params : namedChildren(params)[0] ?? null;
  const hNode = first?.is("identifier") ? first : (first?.field("pattern") ?? null);
  const name = hNode?.text();
  const calls = name
    ? fn.findAll({ rule: { kind: "call_expression" } }).filter((c) => c.field("function")?.text() === name)
    : [];
  return { node: fn, hNode, calls };
}

export interface Injection {
  node: SgNode;
  /** The local name. */
  name: string;
  /** The key it is injected from (`from`, or the name). */
  from: string;
  defaultNode: SgNode | null;
}

/** The `inject` option, array or object form. */
export function findInjections(component: Component): Injection[] {
  const value = strip(optionOf(component, "inject")?.valueNode);
  if (!value) return [];
  if (value.is("array")) {
    return namedChildren(value).filter((i) => i.is("string")).map((i) => ({ node: i, name: unquote(i.text()), from: unquote(i.text()), defaultNode: null }));
  }
  return entriesOf(value).map((entry) => {
    const def = strip(valueOf(entry));
    const name = keyName(entry) ?? "";
    if (def?.is("string")) return { node: entry, name, from: unquote(def.text()), defaultNode: null };
    if (def?.is("object")) {
      const from = entriesOf(def).find((e) => keyName(e) === "from");
      const dflt = entriesOf(def).find((e) => keyName(e) === "default");
      const fromValue = from ? valueOf(from) : null;
      return { node: entry, name, from: fromValue?.is("string") ? unquote(fromValue.text()) : name, defaultNode: dflt ? valueOf(dflt) : null };
    }
    return { node: entry, name, from: name, defaultNode: null };
  });
}

/** Mixins (`mixins: [...]`) and `extends`: the values as written. */
export function findMixins(component: Component): SgNode[] {
  const mixins = strip(optionOf(component, "mixins")?.valueNode);
  const list = mixins?.is("array") ? namedChildren(mixins) : [];
  const extended = optionOf(component, "extends")?.valueNode;
  return extended ? [...list, extended] : list;
}

/** Vue 3's custom directive hooks. */
export const DIRECTIVE_HOOKS = ["created", "beforeMount", "mounted", "beforeUpdate", "updated", "beforeUnmount", "unmounted"] as const;

export interface DirectiveDefinition {
  /** The definition: an object of hooks, or a function (bind + update). */
  node: SgNode;
  name: string | null;
  /** Hooks by name, for the object form. */
  hooks: { name: string; node: SgNode }[];
  /** Where it is registered: `app.directive(...)` or a component's `directives` option. */
  scope: "global" | "local";
}

/** Custom directive definitions: `app.directive(...)` and `directives` options. */
export function findDirectiveDefinitions(root: SgNode): DirectiveDefinition[] {
  const out: DirectiveDefinition[] = [];
  const read = (value: SgNode | null, name: string | null, scope: DirectiveDefinition["scope"]) => {
    const node = strip(value);
    if (!node) return;
    const hooks = node.is("object") ? entriesOf(node).map((e) => ({ name: keyName(e) ?? "", node: e })) : [];
    out.push({ node, name, hooks, scope });
  };
  for (const program of scriptRoots(root)) {
    for (const call of program.findAll({ rule: { kind: "call_expression" } })) {
      const callee = strip(call.field("function"));
      if (!callee?.is("member_expression") || callee.field("property")?.text() !== "directive" || !isAppExpression(callee.field("object"))) continue;
      const [nameArg, definition] = namedChildren(call.field("arguments"));
      if (definition) read(definition, nameArg?.is("string") ? unquote(nameArg.text()) : null, "global");
    }
  }
  for (const component of findComponents(root)) {
    for (const member of findMembers(component, "directives")) read(member.valueNode, member.name, "local");
  }
  return out;
}
