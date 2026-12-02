import type { Edit, SgNode } from "codemod/ast-grep";
import { code, ensureImport, freshName, insertBefore, remove, replace, type FileChange } from "codemod/ast-edit";
import {
  apiOf,
  args,
  attributesOf,
  attributeValue,
  importTable,
  paramsOf,
  SOLID_MODULES,
  tagNameOf,
  unquote,
  usesOf,
  where,
} from "./bindings.ts";
import { MOVED_MODULES, RENAMED, moduleFor } from "./modules.ts";
import type { Component, ControlFlow, DirectiveUse, Effect, Provider, State } from "./read.ts";
import type { Major } from "./version.ts";

export type Change = Edit | FileChange;

function fail(node: SgNode, why: string): never {
  throw new Error(`${where(node)}: ${why}`);
}

const isFunction = (n: SgNode | null | undefined): boolean =>
  !!n && (n.is("arrow_function") || n.is("function_expression"));

/** Make Solid's `name` available in `node`'s file for `major`, under a fresh local name if taken. */
export function ensureSolidImport(node: SgNode, name: string, major: Major): { name: string; edit: Edit | null } {
  return ensureImport(node, { from: moduleFor(name, major), name });
}

// ---- Imports and renames ------------------------------------------------------

/**
 * Solid 1.x imports in `root`'s file, as 2.0 has them: subpaths move
 * (`solid-js/web` → `@solidjs/web`, `solid-js/store` → `solid-js`), and the
 * exports 2.0 renamed take their new names (`Suspense` → `Loading`,
 * `mergeProps` → `merge`, `onMount` → `onSettled`...), at every use in the
 * file: JSX tags, calls, `S.Suspense` on a namespace import. A renamed import
 * whose new name the file already uses keeps its local name with an alias
 * (`Loading as Suspense`). Removed exports (`batch`, `Index`,
 * `createResource`...) stay for their own helpers.
 *
 * `onMount(() => expr)` becomes `onSettled(() => { expr; })`, since
 * `onSettled` treats a returned function as cleanup.
 */
export function migrateImports(root: SgNode): Change[] {
  const changes: Change[] = [];
  const statements = root.findAll({
    rule: { any: [{ kind: "import_statement" }, { kind: "export_statement", has: { field: "source", kind: "string" } }] },
  });
  for (const statement of statements) {
    const source = statement.field("source");
    if (!source) continue;
    const module = unquote(source.text());
    if (!SOLID_MODULES.has(module)) continue;
    const moved = MOVED_MODULES[module];
    if (moved) {
      const quote = source.text()[0];
      changes.push(source.replace(`${quote}${moved}${quote}`));
    }
    for (const spec of statement.findAll({ rule: { any: [{ kind: "import_specifier" }, { kind: "export_specifier" }] } })) {
      const nameNode = spec.field("name");
      const renamed = nameNode && RENAMED[unquote(nameNode.text())];
      if (!nameNode || !renamed) continue;
      const alias = spec.field("alias");
      if (alias || spec.is("export_specifier")) {
        changes.push(nameNode.replace(renamed));
        continue;
      }
      if (freshName(root, renamed) !== renamed) {
        changes.push(spec.replace(`${renamed} as ${nameNode.text()}`));
        continue;
      }
      changes.push(nameNode.replace(renamed));
      for (const use of usesOf(nameNode)) {
        if (use.getRoot().filename() !== root.getRoot().filename()) continue;
        changes.push(...renameUse(use, nameNode.text(), renamed));
      }
    }
  }
  // Members of a Solid namespace import: S.Suspense, <S.ErrorBoundary>.
  for (const [local, entry] of importTable(root)) {
    if (entry.imported !== "*" || !SOLID_MODULES.has(entry.module)) continue;
    for (const member of root.findAll({
      rule: {
        any: [{ kind: "member_expression" }, { kind: "nested_identifier" }],
        regex: `^${local}\\.(${Object.keys(RENAMED).join("|")})$`,
      },
    })) {
      const property = member.field("property") ?? member.child(member.children().length - 1)!;
      const renamed = RENAMED[property.text()]!;
      changes.push(property.replace(renamed));
      if (property.text() === "onMount") changes.push(...onSettledBody(member));
    }
  }
  return changes;
}

function renameUse(use: SgNode, from: string, to: string): Change[] {
  const out: Change[] = [use.replace(to)];
  if (from === "onMount") out.push(...onSettledBody(use));
  return out;
}

/** `onMount(() => expr)`: a concise body's value would become cleanup under onSettled, so make it a block. */
function onSettledBody(callee: SgNode): Change[] {
  const call = callee.parent();
  if (!call?.is("call_expression") || call.field("function")?.key() !== callee.key()) return [];
  const fn = args(call)[0];
  const body = fn?.is("arrow_function") ? fn.field("body") : null;
  if (!body || body.is("statement_block")) return [];
  return [body.replace(`{ ${body.text()}; }`)];
}

// ---- Control flow -------------------------------------------------------------

/**
 * `<Index each={x}>{(item, i) => ...}</Index>` → `<For each={x} keyed={false}>`.
 * The callback keeps its shape: in both, `item` is an accessor and `i` a number.
 */
export function migrateIndex(flow: ControlFlow): Change[] {
  if (flow.api !== "Index") fail(flow.node, `expected <Index>, got <${flow.api}>`);
  const { name: For, edit } = ensureImport(flow.node, { from: "solid-js", name: "For" });
  const changes: Change[] = edit ? [edit] : [];
  const openName = tagNameOf(flow.node)!;
  changes.push(openName.replace(For));
  const each = attributesOf(flow.node).get("each");
  if (!each) fail(flow.node, "<Index> without `each`");
  if (!attributesOf(flow.node).has("keyed")) changes.push(each.replace(`${each.text()} keyed={false}`));
  if (flow.node.is("jsx_element")) {
    const close = flow.node.field("close_tag")?.field("name");
    if (close) changes.push(close.replace(For));
  }
  return changes;
}

/**
 * `<ErrorBoundary fallback={(err, reset) => ...}>`'s `err` is a value in 1.x
 * and an accessor in 2.0's `<Errored>`: each use of it becomes `err()`.
 * (`migrateImports` renames the tag.)
 */
export function migrateErrorBoundaryFallback(flow: ControlFlow): Change[] {
  if (flow.api !== "ErrorBoundary" && flow.api !== "Errored") fail(flow.node, `expected <ErrorBoundary>, got <${flow.api}>`);
  const fallback = flow.attributes.get("fallback") ?? null;
  if (!fallback || !isFunction(fallback)) {
    if (fallback && (fallback.is("identifier") || fallback.is("member_expression"))) {
      fail(fallback, "the fallback is a function defined elsewhere; its error parameter must become an accessor (`err()`) there");
    }
    return [];
  }
  const errParam = paramsOf(fallback)[0];
  if (!errParam) return [];
  if (!errParam.is("identifier")) fail(errParam, "a destructured error parameter can't become an accessor; name it and read err()");
  return usesOf(errParam).map((use) => use.replace(`${use.text()}()`));
}

/** `<Ctx.Provider value={v}>...</Ctx.Provider>` → `<Ctx value={v}>...</Ctx>`: in 2.0 the context is the provider. */
export function migrateProvider(provider: Provider): Change[] {
  if (!provider.dotProvider) return [];
  const contextName = provider.context.nameNode?.text();
  const out: Change[] = [];
  const open = tagNameOf(provider.node)!;
  const name = open.text().replace(/\.Provider$/, "") || contextName!;
  out.push(open.replace(name));
  if (provider.node.is("jsx_element")) {
    const close = provider.node.field("close_tag")?.field("name");
    if (close) out.push(close.replace(name));
  }
  return out;
}

/** Every `classList={...}` attribute in `node`'s subtree. */
export function findClassLists(node: SgNode): SgNode[] {
  return node.findAll({ rule: { kind: "jsx_attribute", has: { kind: "property_identifier", regex: "^classList$" } } });
}

/**
 * `classList={{ a: x() }}` → `class={{ a: x() }}`; with a `class` attribute
 * on the element too, both merge: `class={["card", { a: x() }]}`.
 */
export function migrateClassList(attr: SgNode): Change[] {
  const value = attributeValue(attr);
  if (!value) fail(attr, "classList without a value");
  const tag = attr.parent()!;
  const classAttr = tag.children().find((n) => n.is("jsx_attribute") && n.child(0)?.text() === "class");
  if (!classAttr) return [attr.replace(`class={${value.text()}}`)];
  const classValue = attributeValue(classAttr);
  const first = classValue?.is("string") ? classValue.text() : classValue?.text() ?? '""';
  return [remove(classAttr), attr.replace(`class={[${first}, ${value.text()}]}`)];
}

/**
 * A 1.x directive use `use:tooltip={opts}` → `ref={tooltip(() => opts)}`
 * (`use:autofocus` → `ref={autofocus(() => true)}`), matching the accessor a
 * 1.x directive received. An existing `ref` joins it in an array. The
 * directive's own definition must become a 2.0 directive factory; this
 * helper changes the use only.
 */
export function migrateDirectiveUse(use: DirectiveUse): Change[] {
  const value = use.valueNode ? use.valueNode.text() : "true";
  const call = `${use.name}(() => ${value})`;
  const tag = use.node.parent()!;
  const ref = tag.children().find((n) => n.is("jsx_attribute") && n.child(0)?.text() === "ref");
  if (!ref) return [use.node.replace(`ref={${call}}`)];
  const refValue = attributeValue(ref);
  if (!refValue) fail(ref, "ref without a value");
  const merged = refValue.is("array") ? `[${refValue.text().slice(1, -1).trim()}, ${call}]` : `[${refValue.text()}, ${call}]`;
  return [remove(use.node), ref.replace(`ref={${merged}}`)];
}

// ---- Effects --------------------------------------------------------------------

/**
 * `createEffect(on(deps, (value, prev) => ...))` → `createEffect(deps, (value, prev) => ...)`,
 * the 2.0 compute/apply split (`on([a, b], fn)` computes `() => [a(), b()]`;
 * `{ defer: true }` moves to the effect's options).
 *
 * @throws for an effect without `on()`: which reads are dependencies and which
 * are side effects isn't mechanical. `toTrackedEffect` keeps such an effect
 * as one callback.
 */
export function migrateEffect(effect: Effect): Change[] {
  if (effect.applyNode) return [];
  const on = effect.onNode;
  if (!on) fail(effect.node, "a one-function effect has no mechanical compute/apply split; split it by hand or use toTrackedEffect");
  const [deps, fn, options] = args(on);
  if (!deps || !fn) fail(on, "on() needs dependencies and a function");
  if (isFunction(fn) && paramsOf(fn).length > 2) {
    fail(fn, "on()'s third parameter (the previous result) has no 2.0 equivalent");
  }
  let compute = deps.text();
  if (deps.is("array")) {
    const items = deps.children().filter((n) => n.isNamed());
    compute = `() => [${items.map((item) => (isFunction(item) ? `(${item.text()})()` : `${item.text()}()`)).join(", ")}]`;
  }
  const extra = args(effect.node).slice(1);
  if (extra.length) fail(extra[0]!, "an initial value next to on() has no 2.0 equivalent");
  const parts = [compute, fn.text()];
  if (options) parts.push(options.text());
  return [replace(effect.node.field("arguments")!, `(${parts.join(", ")})`)];
}

/**
 * `createEffect(fn)` → `createTrackedEffect(fn)`: 2.0's single-callback
 * effect, which tracks and runs side effects in one function (and may re-run
 * while async work settles). The mechanical fallback when `migrateEffect`
 * can't split an effect.
 */
export function toTrackedEffect(effect: Effect): Change[] {
  if (effect.api !== "createEffect" || effect.applyNode || effect.onNode) {
    fail(effect.node, "only a one-function createEffect becomes createTrackedEffect");
  }
  if (effect.optionsNode) fail(effect.optionsNode, "1.x's initial value has no createTrackedEffect equivalent");
  const { name, edit } = ensureImport(effect.node, { from: "solid-js", name: "createTrackedEffect" });
  return [...(edit ? [edit] : []), effect.node.field("function")!.replace(name)];
}

// ---- Batching and stores -----------------------------------------------------------

/**
 * `batch(() => { a(); b(); })` as a statement → `a(); b(); flush();`.
 * 2.0 batches every update; the `flush()` keeps 1.x's "values are current
 * once batch returns".
 *
 * @throws when batch's result is used.
 */
export function migrateBatch(call: SgNode): Change[] {
  if (apiOf(call.field("function"))?.name !== "batch") fail(call, "not a batch() call");
  const statement = call.parent();
  if (!statement?.is("expression_statement")) fail(call, "batch()'s return value is used; 2.0 has no batch to return it");
  const fn = args(call)[0];
  if (!isFunction(fn)) fail(call, "batch() takes a function defined elsewhere; inline it by hand");
  const body = fn.field("body")!;
  const { name: flush, edit } = ensureImport(call, { from: "solid-js", name: "flush" });
  const inner = body.is("statement_block")
    ? body.children().filter((n) => n.isNamed()).map((n) => n.text()).join("\n")
    : `${body.text()};`;
  return [...(edit ? [edit] : []), replace(statement, code(`${inner}\n${flush}();`))];
}

/** `setStore(produce((s) => { ... }))` → `setStore((s) => { ... })`: 2.0 setters take a draft. */
export function migrateProduce(call: SgNode): Change[] {
  if (apiOf(call.field("function"))?.name !== "produce") fail(call, "not a produce() call");
  const fn = args(call)[0];
  if (!fn) fail(call, "produce() without a function");
  return [call.replace(fn.text())];
}

const PRIMITIVE = new Set(["number", "string", "template_string", "true", "false", "null", "undefined", "unary_expression", "update_expression"]);

/** Whether `node` evaluates to a non-object: literals and arithmetic, not `a || b`, `a ?? b`. */
function isPrimitive(node: SgNode): boolean {
  if (node.is("binary_expression")) return !["||", "&&", "??"].includes(node.field("operator")?.text() ?? "");
  return PRIMITIVE.has(String(node.kind()));
}

/** `node`'s text with each of `uses` replaced by `text`. */
function textReplacing(node: SgNode, uses: SgNode[], text: string): string {
  const start = node.range().start.index;
  let out = node.text();
  for (const use of [...uses].sort((a, b) => b.range().start.index - a.range().start.index)) {
    const { start: from, end: to } = use.range();
    out = out.slice(0, from.index - start) + text + out.slice(to.index - start);
  }
  return out;
}

/**
 * A 1.x path setter → a 2.0 draft write:
 * `setStore("user", "name", "B")` → `setStore((s) => { s.user.name = "B"; })`,
 * `setStore("count", (c) => c + 1)` → `setStore((s) => { s.count = s.count + 1; })`,
 * `setStore("user", { name: "B" })` → `setStore((s) => { Object.assign(s.user, { name: "B" }); })`
 * (1.x merged objects shallowly).
 *
 * @throws for path parts other than string and number literals (filters,
 * ranges), and for values it can't tell are objects or not.
 */
export function migrateStoreSetter(call: SgNode, state: State): Change[] {
  const parts = args(call);
  if (parts.length < 1) fail(call, "store setter without arguments");
  if (parts.length === 1 && isFunction(parts[0])) return []; // already a draft (or produce) setter
  const value = parts[parts.length - 1]!;
  const path = parts.slice(0, -1);
  const draft = freshName(call, "s");
  let target = draft;
  for (const part of path) {
    if (part.is("string")) {
      const key = unquote(part.text());
      target += /^[A-Za-z_$][\w$]*$/.test(key) ? `.${key}` : `[${part.text()}]`;
    } else if (part.is("number")) target += `[${part.text()}]`;
    else fail(part, "only string and number path parts become draft writes; rewrite filters and ranges by hand");
  }
  let assign: string;
  if (isFunction(value)) {
    const params = paramsOf(value);
    const body = value.field("body")!;
    if (params.length > 1 || body.is("statement_block")) fail(value, "an updater with a block body or a second parameter needs a hand rewrite");
    const inner = body.is("parenthesized_expression") ? body.children().find((n) => n.isNamed())! : body;
    let expr = body.text();
    if (params[0]) {
      if (!params[0].is("identifier")) fail(params[0], "a destructured updater parameter needs a hand rewrite");
      expr = textReplacing(body, usesOf(params[0]).filter((use) => body.contains(use)), target);
    }
    if (inner.is("object")) assign = `Object.assign(${target}, ${expr.replace(/^\(([\s\S]*)\)$/, "$1")})`;
    else if (isPrimitive(inner)) assign = `${target} = ${expr}`;
    else fail(value, "can't tell whether the updater returns an object (1.x merges objects, 2.0 assigns); rewrite by hand");
  } else if (value.is("object")) {
    assign = `Object.assign(${target}, ${value.text()})`;
  } else if (isPrimitive(value) || value.is("array")) {
    assign = `${target} = ${value.text()}`;
  } else {
    fail(value, "can't tell whether the value is an object (1.x merges objects, 2.0 assigns); rewrite by hand");
  }
  if (path.length === 0 && !assign.startsWith("Object.assign")) fail(value, "a whole-store value that isn't an object");
  void state;
  return [replace(call.field("arguments")!, `((${draft}) => { ${assign}; })`)];
}

// ---- Props ---------------------------------------------------------------------------

/**
 * `const [local, others] = splitProps(props, ["a", "b"])` →
 * `const others = omit(props, "a", "b")`, with `local.a` read as `props.a`.
 * Several key groups omit all their keys from the rest.
 *
 * @throws when a group is used other than by property reads (`{...local}`).
 */
export function migrateSplitProps(call: SgNode): Change[] {
  if (apiOf(call.field("function"))?.name !== "splitProps") fail(call, "not a splitProps() call");
  const declarator = call.parent();
  const pattern = declarator?.is("variable_declarator") ? declarator.field("name") : null;
  if (!pattern?.is("array_pattern")) fail(call, "splitProps()'s result isn't destructured into an array");
  const [source, ...groups] = args(call);
  if (!source?.is("identifier")) fail(call, "splitProps() of something other than a props variable");
  const names = pattern.children().filter((n) => n.isNamed());
  const keys: string[] = [];
  for (const group of groups) {
    if (!group.is("array")) fail(group, "a key list that isn't an array literal");
    for (const key of group.children().filter((n) => n.isNamed())) {
      if (!key.is("string")) fail(key, "a key that isn't a string literal");
      keys.push(key.text());
    }
  }
  const changes: Change[] = [];
  names.slice(0, groups.length).forEach((name) => {
    if (!name.is("identifier")) fail(name, "a destructured group needs a hand rewrite");
    for (const use of usesOf(name)) {
      const parent = use.parent();
      if (!parent?.is("member_expression") || parent.field("object")?.key() !== use.key()) {
        fail(use, `\`${name.text()}\` is used whole; 2.0's omit() gives only the rest`);
      }
      changes.push(use.replace(source.text()));
    }
  });
  const rest = names[groups.length];
  const { name: omit, edit } = ensureImport(call, { from: "solid-js", name: "omit" });
  if (edit) changes.push(edit);
  if (rest) {
    changes.push(pattern.replace(rest.text()));
    changes.push(call.replace(`${omit}(${[source.text(), ...keys].join(", ")})`));
  } else {
    changes.push(remove(declarator!.parent()!.children().filter((n) => n.is("variable_declarator")).length === 1 ? declarator!.parent()! : declarator!));
  }
  return changes;
}

/**
 * `function Card({ title, size = "md", ...rest })` → `function Card(props)`
 * with `props.title`, defaults through `merge` (2.0) / `mergeProps` (1.x),
 * and the rest through `omit` (2.0) / `splitProps` (1.x). Destructured props
 * lose reactivity in Solid; this keeps every read live.
 *
 * @throws for nested patterns or computed keys.
 */
export function migrateDestructuredProps(component: Component, major: Major): Change[] {
  const pattern = component.propsNode;
  if (!pattern?.is("object_pattern")) return [];
  const body = component.node.field("body");
  if (!body) fail(component.node, "a component without a body");
  const propsName = freshName(component.node, "props");
  const changes: Change[] = [];
  const defaults: string[] = [];
  const keys: string[] = [];
  let restName: string | null = null;
  for (const entry of pattern.children().filter((n) => n.isNamed())) {
    let key: string;
    let local: SgNode;
    if (entry.is("shorthand_property_identifier_pattern")) {
      key = entry.text();
      local = entry;
    } else if (entry.is("object_assignment_pattern")) {
      local = entry.field("left")!;
      key = local.text();
      defaults.push(`${key}: ${entry.field("right")!.text()}`);
    } else if (entry.is("pair_pattern")) {
      const keyNode = entry.field("key")!;
      if (keyNode.is("computed_property_name")) fail(keyNode, "a computed prop key needs a hand rewrite");
      key = unquote(keyNode.text());
      let value = entry.field("value")!;
      if (value.is("assignment_pattern")) {
        defaults.push(`${JSON.stringify(key)}: ${value.field("right")!.text()}`);
        value = value.field("left")!;
      }
      if (!value.is("identifier")) fail(value, "a nested props pattern needs a hand rewrite");
      local = value;
    } else if (entry.is("rest_pattern")) {
      restName = entry.children().find((n) => n.is("identifier"))!.text();
      continue;
    } else {
      fail(entry, "an unsupported props pattern");
    }
    keys.push(key);
    const access = /^[A-Za-z_$][\w$]*$/.test(key) ? `${propsName}.${key}` : `${propsName}[${JSON.stringify(key)}]`;
    for (const use of usesOf(local)) {
      const parent = use.parent();
      if (parent?.is("shorthand_property_identifier")) changes.push(use.replace(`${key}: ${access}`));
      else if (use.is("shorthand_property_identifier")) changes.push(use.replace(`${use.text()}: ${access}`));
      else changes.push(use.replace(access));
    }
  }
  const lines: string[] = [];
  let paramName = propsName;
  if (defaults.length) {
    const api = major === 2 ? "merge" : "mergeProps";
    const { name, edit } = ensureImport(component.node, { from: "solid-js", name: api });
    if (edit) changes.push(edit);
    paramName = freshName(component.node, `_${propsName}`);
    lines.push(`const ${propsName} = ${name}({ ${defaults.join(", ")} }, ${paramName});`);
  }
  if (restName) {
    const quoted = keys.map((k) => JSON.stringify(k));
    if (major === 2) {
      const { name, edit } = ensureImport(component.node, { from: "solid-js", name: "omit" });
      if (edit) changes.push(edit);
      lines.push(`const ${restName} = ${name}(${[propsName, ...quoted].join(", ")});`);
    } else {
      const { name, edit } = ensureImport(component.node, { from: "solid-js", name: "splitProps" });
      if (edit) changes.push(edit);
      lines.push(`const [, ${restName}] = ${name}(${propsName}, [${quoted.join(", ")}]);`);
    }
  }
  const typeAnnotation = pattern.parent()?.is("required_parameter") ? pattern.parent()!.field("type")?.text() ?? "" : "";
  changes.push(pattern.replace(paramName));
  void typeAnnotation;
  if (lines.length) {
    if (body.is("statement_block")) {
      const first = body.children().find((n) => n.isNamed());
      if (first) changes.push(insertBefore(first, code(lines.join("\n"))));
      else changes.push(body.replace(`{\n${lines.join("\n")}\n}`));
    } else {
      changes.push(replace(body, code(`{\n${lines.join("\n")}\nreturn ${body.text()};\n}`)));
    }
  }
  return changes;
}

// ---- Resources -------------------------------------------------------------------------

/**
 * `const [user] = createResource(id, fetchUser)` →
 * `const user = createMemo(() => fetchUser(id()))`, the 2.0 async memo
 * (a source of `false`, `null` or `undefined` skips the fetch, as in 1.x).
 * `refetch()` becomes `refresh(user)`, `user.latest` becomes `latest(user)`.
 *
 * @throws for `user.loading`, `user.error`, `user.state` and `mutate`: they
 * become `<Loading>`, `<Errored>` and optimistic writes, which reshape the
 * component, not the line.
 */
export function migrateResource(state: State): Change[] {
  if (state.api !== "createResource") fail(state.node, "not a createResource() call");
  const [first, second] = state.argumentNodes;
  if (!first) fail(state.node, "createResource() without a fetcher");
  const fetcher = second && !second.is("object") ? second : first;
  const source = fetcher === second ? first : null;
  const options = fetcher === second ? state.argumentNodes[2] : state.argumentNodes[1];
  if (options) fail(options, "resource options (initialValue, ssrLoadFrom, storage) need a hand rewrite");
  if (isFunction(fetcher) && paramsOf(fetcher).length > (source ? 1 : 0)) {
    fail(fetcher, "the fetcher reads `{ value, refetching }`, which 2.0 doesn't pass");
  }
  const changes: Change[] = [];
  const { name: createMemo, edit } = ensureImport(state.node, { from: "solid-js", name: "createMemo" });
  if (edit) changes.push(edit);
  const getter = state.getterNode;
  if (!getter) fail(state.node, "the resource's value isn't named");
  const call = isFunction(fetcher) ? `(${fetcher.text()})` : fetcher.text();
  let body: string;
  if (!source) body = `() => ${call}()`;
  else {
    const read = isFunction(source) ? `(${source.text()})()` : source.is("identifier") || source.is("member_expression") ? `${source.text()}()` : null;
    if (read === null) body = `() => ${call}(${source.text()})`;
    else {
      const s = freshName(state.node, "source");
      body = `() => { const ${s} = ${read}; return ${s} == null || ${s} === false ? undefined : ${call}(${s}); }`;
    }
  }
  changes.push(state.declaratorNode!.field("name")!.replace(getter.text()));
  changes.push(replace(state.node, code(`${createMemo}(${body})`)));
  for (const use of usesOf(getter)) {
    const parent = use.parent();
    if (parent?.is("member_expression") && parent.field("object")?.key() === use.key()) {
      const prop = parent.field("property")!.text();
      if (prop === "latest") {
        const { name: latest, edit: e } = ensureImport(use, { from: "solid-js", name: "latest" });
        if (e) changes.push(e);
        changes.push(parent.replace(`${latest}(${use.text()})`));
      } else fail(parent, `\`${parent.text()}\` has no line-for-line 2.0 form; use <Loading>/<Errored> or isPending()`);
    }
  }
  const actions = state.actionsNode;
  if (actions) {
    if (!actions.is("object_pattern")) fail(actions, "resource actions not destructured by name");
    for (const entry of actions.children().filter((n) => n.isNamed())) {
      const key = entry.is("pair_pattern") ? entry.field("key")!.text() : entry.text();
      const local = entry.is("pair_pattern") ? entry.field("value")! : entry;
      if (key !== "refetch") fail(entry, `\`${key}\` has no line-for-line 2.0 form (mutate becomes an optimistic write)`);
      const { name: refresh, edit: e } = ensureImport(state.node, { from: "solid-js", name: "refresh" });
      if (e) changes.push(e);
      for (const use of usesOf(local)) {
        const call = use.parent();
        if (call?.is("call_expression") && call.field("function")?.key() === use.key()) {
          changes.push(call.replace(`${refresh}(${getter.text()})`));
        } else {
          changes.push(use.replace(`() => ${refresh}(${getter.text()})`));
        }
      }
    }
  }
  return changes;
}
