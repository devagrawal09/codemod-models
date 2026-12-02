import type { Edit, SgNode } from "codemod/ast-grep";
import { code, ensureImport, insertAfter, insertBefore, remove, replace } from "codemod/ast-edit";
import type { CommitChange } from "codemod/workflow";
import { react as react18, type Component, type ContextUse } from "@codemod-models/react-18";
import { react as react19 } from "@codemod-models/react-19";

import { args, at, isFree, localUses, namedChildren, staticAssignments, unquote } from "./syntax.ts";

// Helpers take records from the React 18 model and write React 19 code. They
// read through an unchecked 18 model: the caller's model already checked the file.
const old = () => react18({ checkVersion: false });

function nameOf(component: Component): string {
  return component.name ?? "the default-exported component";
}

/** The call that wraps `fn` in `name` (`forwardRef(fn)`). */
function wrapperCall(fn: SgNode, name: string): SgNode | null {
  const call = fn.parent()?.parent();
  if (!call?.is("call_expression")) return null;
  const ref = old().apiOf(call.field("function"));
  return ref?.module === "react" && ref.name === name ? call : null;
}

/** `React.X` when the file has React's namespace, else an import of `X`. */
function reactType(node: SgNode, name: string): { text: string; edit: Edit | null } {
  const root = node.getRoot().root();
  for (const statement of root.findAll({ rule: { kind: "import_statement" } })) {
    if (unquote(statement.field("source")?.text() ?? "") !== "react") continue;
    const clause = statement.find({ rule: { kind: "import_clause" } });
    const namespace =
      clause?.find({ rule: { kind: "namespace_import" } })?.find({ rule: { kind: "identifier" } }) ??
      namedChildren(clause).find((child) => child.is("identifier"));
    if (namespace) return { text: `${namespace.text()}.${name}`, edit: null };
  }
  const { name: local, edit } = ensureImport(node, { from: "react", name });
  return { text: local, edit };
}

function typeOfParam(param: SgNode | null | undefined): string | null {
  const annotation = param?.parent()?.field("type");
  return annotation ? annotation.text().replace(/^:\s*/, "") : null;
}

/**
 * `forwardRef` to `ref` as a prop. The function keeps its body; `ref` joins
 * its props, with the props type widened to take it.
 *
 * ```tsx
 * const Input = forwardRef<HTMLInputElement, Props>((props, ref) => <input ref={ref} {...props} />);
 * // →
 * const Input = ({ ref, ...props }: Props & { ref?: React.Ref<HTMLInputElement> }) => <input ref={ref} {...props} />;
 * ```
 */
export function migrateForwardRef(component: Component): CommitChange[] {
  if (!component.wrappers.includes("forwardRef")) {
    throw new Error(`${at(component.node)}: ${nameOf(component)} isn't wrapped in forwardRef`);
  }
  const fn = component.functionNode;
  const call = wrapperCall(fn, "forwardRef");
  if (!call) throw new Error(`${at(component.node)}: can't find the forwardRef call around ${nameOf(component)}`);
  const edits: Edit[] = [];

  const props = component.propsNode;
  const ref = component.refNode;
  const refEntry = !ref ? null : ref.text() === "ref" ? "ref" : `ref: ${ref.text()}`;
  let pattern: string;
  if (!props) {
    pattern = refEntry ? `{ ${refEntry} }` : "";
  } else if (props.is("object_pattern")) {
    const entries = namedChildren(props).map((entry) => entry.text());
    const restAt = entries.findIndex((entry) => entry.startsWith("..."));
    if (refEntry) entries.splice(restAt === -1 ? entries.length : restAt, 0, refEntry);
    pattern = `{ ${entries.join(", ")} }`;
  } else {
    pattern = refEntry ? `{ ${refEntry}, ...${props.text()} }` : props.text();
  }

  // The props type: the parameter's annotation, else forwardRef's second type argument.
  const typeArguments = namedChildren(call.field("type_arguments"));
  const propsType = typeOfParam(props) ?? typeArguments[1]?.text() ?? null;
  const refType = typeOfParam(ref) ?? (typeArguments[0] ? `Ref<${typeArguments[0].text()}>` : null);
  let annotation = "";
  if (propsType || refType) {
    let refTypeText = refType;
    if (refType?.startsWith("Ref<")) {
      const reference = reactType(call, "Ref");
      if (reference.edit) edits.push(reference.edit);
      refTypeText = `${reference.text}${refType.slice(3)}`;
    }
    const widened = refEntry && refTypeText ? `{ ref?: ${refTypeText} }` : null;
    annotation = `: ${[propsType, widened].filter(Boolean).join(" & ") || "{}"}`;
  }

  const parameters = fn.field("parameters") ?? fn.field("parameter");
  if (!parameters) throw new Error(`${at(fn)}: can't find ${nameOf(component)}'s parameters`);
  edits.push(replace(parameters, pattern ? `(${pattern}${annotation})` : "()"));
  edits.push(replace(call, code("$FN", { FN: fn })));
  return edits;
}

/** `<Ctx.Provider value>` to `<Ctx value>`. */
export function migrateContextProvider(use: ContextUse): CommitChange[] {
  if (use.kind !== "provider") throw new Error(`${at(use.node)}: not a context provider`);
  const opening = use.node.is("jsx_element") ? use.node.field("open_tag")! : use.node;
  const tag = opening.field("name")!;
  if (!tag.is("member_expression")) return [];
  const context = use.contextNode.text();
  const edits = [replace(tag, context)];
  const closing = use.node.field("close_tag")?.field("name");
  if (closing) edits.push(replace(closing, context));
  return edits;
}

/** `useContext(Ctx)` to `use(Ctx)`. */
export function migrateUseContext(use: ContextUse): CommitChange[] {
  if (use.kind !== "useContext") throw new Error(`${at(use.node)}: not a useContext() call`);
  return renameReactCall(use.node, "use");
}

/** `useFormState` from react-dom to `useActionState` from react. Same arguments. */
export function migrateUseFormState(call: SgNode): CommitChange[] {
  const ref = old().apiOf(call.field("function"));
  if (ref?.module !== "react-dom" || ref.name !== "useFormState") {
    throw new Error(`${at(call)}: not react-dom's useFormState()`);
  }
  return renameReactCall(call, "useActionState");
}

function renameReactCall(call: SgNode, name: string): Edit[] {
  const callee = call.field("function")!;
  if (callee.is("member_expression") && old().apiOf(callee.field("object"))?.module === "react") {
    return [replace(callee.field("property")!, name)];
  }
  const { name: local, edit } = ensureImport(call, { from: "react", name });
  return [...(edit ? [edit] : []), replace(callee, local)];
}

/**
 * `ReactDOM.render(element, container)` to `createRoot(container).render(element)`,
 * and `hydrate(element, container)` to `hydrateRoot(container, element)`, from
 * `react-dom/client`.
 *
 * @throws for a render callback, or `unmountComponentAtNode` (it needs the root).
 */
export function migrateRender(call: SgNode): CommitChange[] {
  const ref = old().apiOf(call.field("function"));
  if (ref?.module !== "react-dom") throw new Error(`${at(call)}: not a react-dom call`);
  const [element, container, callback] = args(call);
  if (ref.name === "unmountComponentAtNode") {
    throw new Error(`${at(call)}: unmountComponentAtNode needs the root createRoot() returned; call root.unmount() there`);
  }
  if (ref.name !== "render" && ref.name !== "hydrate") throw new Error(`${at(call)}: not render() or hydrate()`);
  if (callback) throw new Error(`${at(call)}: ${ref.name}() with a callback has no createRoot equivalent; move the callback into an effect`);
  if (!element || !container) throw new Error(`${at(call)}: ${ref.name}() needs an element and a container`);
  const api = ref.name === "render" ? "createRoot" : "hydrateRoot";
  const { name, edit } = ensureImport(call, { from: "react-dom/client", name: api });
  const replacement =
    api === "createRoot"
      ? code(`${name}($C).render($E)`, { C: container, E: element })
      : code(`${name}($C, $E)`, { C: container, E: element });
  return [...(edit ? [edit] : []), replace(call, replacement)];
}

/**
 * `Component.defaultProps = { … }` on a function component to defaults in its
 * destructuring (React 19 ignores `defaultProps` on function components).
 *
 * ```tsx
 * function Badge({ tone }) { … }  Badge.defaultProps = { tone: "info" };
 * // →
 * function Badge({ tone = "info" }) { … }
 * ```
 */
export function migrateDefaultProps(component: Component): CommitChange[] {
  if (component.kind === "class") {
    throw new Error(`${at(component.node)}: class components keep defaultProps on React 19`);
  }
  const statements = staticAssignments(component.node, component.name, "defaultProps");
  if (!statements.length) return [];
  if (statements.length > 1) throw new Error(`${at(statements[1])}: ${nameOf(component)}.defaultProps is set twice`);
  const statement = statements[0];
  const object = namedChildren(statement)[0].field("right");
  if (!object?.is("object")) throw new Error(`${at(statement)}: defaultProps isn't an object literal`);
  const defaults: { name: string; value: SgNode }[] = [];
  for (const entry of namedChildren(object)) {
    const key = entry.is("pair") ? entry.field("key") : null;
    const value = entry.field("value");
    if (!key || !value || key.is("computed_property_name")) {
      throw new Error(`${at(entry)}: only plain "name: value" entries can move into the destructuring`);
    }
    defaults.push({ name: unquote(key.text()), value });
  }

  const edits: Edit[] = [remove(statement)];
  const props = component.propsNode;
  const scope = component.functionNode;
  if (props?.is("object_pattern")) {
    const entries = old().propsOf(component);
    const rest = entries.find((entry) => entry.rest);
    const added: string[] = [];
    for (const { name, value } of defaults) {
      const entry = entries.find((e) => e.name === name && !e.rest);
      if (!entry) {
        added.push(`${name} = ${value.text()}`);
        continue;
      }
      if (entry.defaultNode) throw new Error(`${at(entry.node)}: "${name}" already has a default`);
      edits.push(replace(entry.localNode!, `${entry.localNode!.text()} = ${value.text()}`));
    }
    if (added.length) {
      const text = added.join(", ");
      const last = entries.filter((e) => !e.rest).at(-1);
      if (rest) edits.push(insertBefore(rest.node, text));
      else if (last) edits.push(insertAfter(last.node, text));
      else edits.push(replace(props, `{ ${text} }`));
    }
    return edits;
  }
  if (!props) {
    const parameters = scope.field("parameters") ?? scope.field("parameter");
    edits.push(replace(parameters!, `({ ${defaults.map((d) => `${d.name} = ${d.value.text()}`).join(", ")} })`));
    return edits;
  }
  if (!props.is("identifier")) throw new Error(`${at(props)}: can't add defaults to this parameter`);
  // function Badge(props) → function Badge({ tone = "info", ...props }); props.tone → tone
  for (const { name } of defaults) {
    if (!isFree(scope, name)) throw new Error(`${at(props)}: "${name}" is already a name in ${nameOf(component)}`);
  }
  const names = new Set(defaults.map((d) => d.name));
  for (const use of localUses(props, scope)) {
    const member = use.parent();
    const property = member?.is("member_expression") ? member.field("property")?.text() : undefined;
    if (property && names.has(property) && member!.field("object")?.equals(use)) {
      const assigned = member!.parent()?.is("assignment_expression") && member!.parent()!.field("left")?.equals(member!);
      if (assigned) throw new Error(`${at(member!)}: ${nameOf(component)} assigns props.${property}`);
      edits.push(replace(member!, property));
    }
  }
  const pattern = `{ ${[...defaults.map((d) => `${d.name} = ${d.value.text()}`), `...${props.text()}`].join(", ")} }`;
  edits.push(replace(props, pattern));
  return edits;
}

/**
 * `act` from `react-dom/test-utils` to `act` from `react`.
 *
 * @throws when the file imports anything else from it (removed in 19).
 */
export function migrateTestUtilsAct(root: SgNode): CommitChange[] {
  const edits: Edit[] = [];
  for (const statement of root.findAll({ rule: { kind: "import_statement" } })) {
    const source = statement.field("source");
    if (unquote(source?.text() ?? "") !== "react-dom/test-utils") continue;
    const names = statement.findAll({ rule: { kind: "import_specifier" } }).map((s) => s.field("name")?.text());
    const others = names.filter((name) => name !== "act");
    if (others.length || !names.length) {
      throw new Error(`${at(statement)}: react-dom/test-utils is gone in React 19, and only act moves to react (${others.join(", ") || "a namespace import"})`);
    }
    edits.push(replace(source!, source!.text().replace("react-dom/test-utils", "react")));
  }
  return edits;
}

/**
 * Every React 18 → 19 rewrite for one file: forwardRef, defaultProps on
 * function components, propTypes, context providers and `useContext`,
 * `render`/`hydrate`, `useFormState` and test-utils' `act`, with the React and
 * prop-types imports nothing uses afterwards removed. Reads with the React 18
 * model (which checks the file is on 18) and prunes with the React 19 one.
 */
export function migrateFile(root: SgNode): CommitChange[] {
  const from = react18();
  const to = react19({ checkVersion: false });
  const reactDom = (name: string) =>
    root.findAll({ rule: { kind: "call_expression" } }).filter((call) => {
      const api = from.apiOf(call.field("function"));
      return api?.module === "react-dom" && api.name === name;
    });

  const edits = [
    ...from.findComponents(root).flatMap((component) => [
      ...(component.wrappers.includes("forwardRef") ? migrateForwardRef(component) : []),
      ...(component.kind === "function" ? migrateDefaultProps(component) : []),
      ...from.removePropTypes(component),
    ]),
    ...from.findContextUses(root).flatMap((use) =>
      use.kind === "provider" ? migrateContextProvider(use) : use.kind === "useContext" ? migrateUseContext(use) : [],
    ),
    ...[...reactDom("render"), ...reactDom("hydrate")].flatMap(migrateRender),
    ...reactDom("useFormState").flatMap(migrateUseFormState),
    ...migrateTestUtilsAct(root),
  ];
  return edits.length ? to.pruneImports(root, edits) : [];
}
