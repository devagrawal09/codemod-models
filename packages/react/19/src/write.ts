import { type Edit, type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { freshName, remove, replace } from "codemod/ast-edit";
import type { CommitChange } from "codemod/workflow";

import { apiOf, languageOf, REACT_MODULES, unquote } from "./bindings.ts";
import {
  args,
  findAttributes,
  findKinds,
  namedChildren,
  propsOf,
  usagesOf,
  valueUsesOf,
  type Component,
  type Effect,
  type Memo,
  type Prop,
} from "./read.ts";

/** `src/card.tsx:12`, for error messages. */
function at(node: SgNode): string {
  return `${node.getRoot().relativeFilename()}:${node.range().start.line + 1}`;
}

function nameOf(component: Component): string {
  return component.name ?? "the default-exported component";
}

/** Whether `name` is free in `node`'s file. */
function isFree(node: SgNode, name: string): boolean {
  return freshName(node, name) === name;
}

/** Uses of a local binding inside `scope`, the binding itself left out. */
function localUses(binding: SgNode, scope: SgNode): SgNode[] {
  const references = symbols(languageOf(binding)).references.get(binding) ?? [];
  return references
    .map((edge) => edge.node)
    .filter((node) => !node.equals(binding) && scope.contains(node));
}

/** Renames a use, keeping an object shorthand's key (`{ title }` → `{ title: heading }`). */
function renameUse(use: SgNode, from: string, to: string): Edit {
  if (use.is("shorthand_property_identifier")) return replace(use, `${from}: ${to}`);
  return replace(use, to);
}

// ---- Props ---------------------------------------------------------------------

export interface RenamePropOptions {
  /**
   * What to do where the prop can't be followed: a spread at a use
   * (`<Card {...rest} />`), the component passed around as a value, or props
   * that flow on through `...rest` or a whole `props` object. `"throw"` (the
   * default) refuses, naming each place; `"leave"` renames what it can.
   */
  unresolved?: "throw" | "leave";
}

/**
 * An edit of [start, end) in `node`'s file. Started from `node.replace()` so it
 * carries the file the way jssg's own edits do. ast-edit treats neither JSX
 * attributes nor a lone call argument as a list, so adding or removing one with
 * its separator needs a span (GAPS.md).
 */
function span(node: SgNode, start: number, end: number, text: string): Edit {
  const edit = node.replace(text);
  edit.startPos = start;
  edit.endPos = end;
  return edit;
}

/** Remove a JSX attribute and the space before it. */
function removeAttribute(attribute: SgNode): Edit {
  const before = attribute.prev();
  return span(attribute, before ? before.range().end.index : attribute.range().start.index, attribute.range().end.index, "");
}

function unresolvedError(what: string, places: SgNode[], hint: string): Error {
  const list = places.map((place) => `  ${at(place)}: ${place.text().split("\n")[0].slice(0, 80)}`).join("\n");
  return new Error(`${what}:\n${list}\n${hint}`);
}

/** The places a prop could reach the component without a plain attribute. */
function untraceable(component: Component, name: string): SgNode[] {
  const places: SgNode[] = [];
  for (const element of usagesOf(component)) {
    const attributes = findAttributes(element.node);
    if (attributes.some((a) => a.spread) && !attributes.some((a) => a.name === name)) {
      places.push(element.openingNode);
    }
  }
  for (const use of valueUsesOf(component)) {
    if (!createElementProps(use)) places.push(use);
  }
  return places;
}

/** The props object of `createElement(Component, { ... })` when `use` is its first argument. */
function createElementProps(use: SgNode): SgNode | null {
  const call = use.parent()?.parent();
  if (!call?.is("call_expression")) return null;
  const ref = apiOf(call.field("function"));
  if (ref?.name !== "createElement") return null;
  const [type, props] = args(call);
  return type?.equals(use) && props?.is("object") ? props : null;
}

/** How the component's own code receives the prop: edits to rename it there. */
function renameInDeclaration(component: Component, from: string, to: string, places: SgNode[]): Edit[] {
  const props = component.propsNode;
  if (component.kind === "class") return renameInClass(component, from, to, places);
  if (!props) return [];
  if (props.is("identifier")) {
    const edits: Edit[] = [];
    for (const use of localUses(props, component.functionNode)) {
      const member = use.parent();
      if (member?.is("member_expression") && member.field("object")?.equals(use)) {
        const property = member.field("property");
        if (property?.text() === from) edits.push(replace(property, to));
      } else {
        places.push(use); // `props` passed on whole
      }
    }
    return edits;
  }
  if (!props.is("object_pattern")) return [];
  return renameInPattern(props, component.functionNode, from, to, places);
}

function renameInPattern(pattern: SgNode, scope: SgNode, from: string, to: string, places: SgNode[]): Edit[] {
  const entries = propsOfPattern(pattern);
  const entry = entries.find((prop) => prop.name === from && !prop.rest);
  if (!entry) {
    const rest = entries.find((prop) => prop.rest);
    if (rest) places.push(rest.node); // flows on through ...rest
    return [];
  }
  if (entry.node.is("pair_pattern")) return [replace(entry.node.field("key")!, to)];
  const local = entry.localNode!;
  if (!isFree(scope, to)) {
    // Keep the local name: `{ title }` → `{ heading: title }`.
    return [replace(local, `${to}: ${from}`)];
  }
  return [replace(local, to), ...localUses(local, scope).map((use) => renameUse(use, from, to))];
}

function propsOfPattern(pattern: SgNode): Prop[] {
  return propsOf({ propsNode: pattern, functionNode: pattern } as Component);
}

function renameInClass(component: Component, from: string, to: string, places: SgNode[]): Edit[] {
  const edits: Edit[] = [];
  for (const member of component.functionNode.findAll({ rule: { kind: "member_expression" } })) {
    const object = member.field("object");
    if (object?.text() !== "this.props") continue;
    const property = member.field("property");
    if (property?.text() === from) edits.push(replace(property, to));
  }
  for (const declarator of component.functionNode.findAll({ rule: { kind: "variable_declarator" } })) {
    if (declarator.field("value")?.text() !== "this.props") continue;
    const pattern = declarator.field("name");
    const scope = declarator.ancestors().find((a) => a.is("statement_block")) ?? component.functionNode;
    if (pattern?.is("object_pattern")) edits.push(...renameInPattern(pattern, scope, from, to, places));
  }
  return edits;
}

/**
 * Rename a prop everywhere: in the component (its destructuring, `props.x`
 * reads, `this.props.x`) and at every element that renders it, across the
 * workspace, plus `createElement(Component, { x })`.
 *
 * ```tsx
 * renameProp(card, "title", "heading");
 * // function Card({ title }) { return <h2>{title}</h2> }  →  function Card({ heading }) { return <h2>{heading}</h2> }
 * // <Card title="Hi" />                                     →  <Card heading="Hi" />
 * ```
 */
export function renameProp(
  component: Component,
  from: string,
  to: string,
  options: RenamePropOptions = {},
): CommitChange[] {
  const places: SgNode[] = untraceable(component, from);
  const edits = renameInDeclaration(component, from, to, places);
  for (const element of usagesOf(component)) {
    const attributes = findAttributes(element.node);
    const existing = attributes.find((a) => a.name === to);
    const renamed = attributes.find((a) => a.name === from);
    if (!renamed) continue;
    if (existing) throw new Error(`${at(element.node)}: <${element.name}> already has a "${to}" prop`);
    edits.push(replace(renamed.nameNode!, to));
  }
  for (const use of valueUsesOf(component)) {
    const object = createElementProps(use);
    const pair = namedChildren(object).find(
      (p) => (p.is("pair") && unquote(p.field("key")?.text() ?? "") === from) || (p.is("shorthand_property_identifier") && p.text() === from),
    );
    if (!pair) continue;
    edits.push(pair.is("pair") ? replace(pair.field("key")!, to) : replace(pair, `${to}: ${from}`));
  }
  if (places.length && (options.unresolved ?? "throw") === "throw") {
    throw unresolvedError(
      `renameProp(${nameOf(component)}, "${from}", "${to}"): the prop can also arrive where it can't be followed`,
      places,
      'Rename those by hand, or pass { unresolved: "leave" } to rename the rest.',
    );
  }
  return edits;
}

/**
 * Remove a prop the component no longer reads: its entry in the
 * destructuring, and the attribute at every element that renders it.
 *
 * @throws when the component still uses it.
 */
export function removeProp(component: Component, name: string): CommitChange[] {
  const edits: Edit[] = [];
  const entry = propsOf(component).find((prop) => prop.name === name && !prop.rest);
  if (entry) {
    if (component.propsNode?.is("identifier")) {
      throw new Error(`${at(entry.node)}: ${nameOf(component)} reads props.${name}; remove those reads first`);
    }
    if (entry.localNode && localUses(entry.localNode, component.functionNode).length) {
      throw new Error(`${at(entry.node)}: ${nameOf(component)} still uses "${name}"`);
    }
    edits.push(remove(entry.node));
  }
  for (const element of usagesOf(component)) {
    const attribute = findAttributes(element.node).find((a) => a.name === name);
    if (attribute) edits.push(removeAttribute(attribute.node));
  }
  return edits;
}

/**
 * Add an attribute to one element. `value` is an expression (text or a
 * node), a string literal when it starts with a quote, or null for a bare
 * `flag` attribute.
 *
 * @throws when the element already has it.
 */
export function addAttribute(element: SgNode, name: string, value: string | SgNode | null): CommitChange[] {
  const attributes = findAttributes(element);
  if (attributes.some((a) => a.name === name)) throw new Error(`${at(element)}: the element already has "${name}"`);
  const text = typeof value === "string" ? value : value?.text();
  const attribute = text === undefined ? name : /^['"]/.test(text) ? `${name}=${text}` : `${name}={${text}}`;
  const opening = element.is("jsx_element") ? element.field("open_tag")! : element;
  const after = attributes.at(-1)?.node ?? opening.field("name")!;
  return [span(after, after.range().end.index, after.range().end.index, ` ${attribute}`)];
}

// ---- Components ------------------------------------------------------------------

/**
 * Rename a component and every reference to it across the workspace: JSX
 * tags (opening and closing), imports, exports. An import that already
 * renames it (`import { Card as Tile }`) keeps its local name.
 *
 * @throws when a file already uses the new name.
 */
export function renameComponent(component: Component, to: string): CommitChange[] {
  const nameNode = component.nameNode;
  if (!nameNode) throw new Error(`${at(component.node)}: an anonymous component has no name to rename`);
  const from = nameNode.text();
  const references = symbols(languageOf(nameNode)).references.get(nameNode) ?? [];
  const nodes = [nameNode, ...references.map((edge) => edge.node)];
  for (const element of usagesOf(component)) {
    if (element.closingNameNode) nodes.push(element.closingNameNode);
  }
  const seen = new Set<string>();
  const edits: Edit[] = [];
  const checked = new Set<string>();
  for (const node of nodes) {
    if (node.text() !== from || seen.has(node.key())) continue;
    seen.add(node.key());
    const file = node.getRoot().filename();
    if (!checked.has(file)) {
      checked.add(file);
      if (!isFree(node, to)) throw new Error(`${at(node)}: this file already uses the name "${to}"`);
    }
    edits.push(renameUse(node, from, to));
  }
  return edits;
}

// ---- Effects and memos -------------------------------------------------------------

/**
 * Set an effect's or memo's dependency array (adding it when there is none).
 *
 * ```ts
 * setDependencies(effect, ["userId", "page"]); // useEffect(fn) → useEffect(fn, [userId, page])
 * ```
 */
export function setDependencies(hook: Effect | Memo, deps: readonly string[]): CommitChange[] {
  const list = `[${deps.join(", ")}]`;
  if (hook.depsNode) return [replace(hook.depsNode, list)];
  if (!hook.callbackNode) throw new Error(`${at(hook.node)}: ${hook.kind}() has no callback`);
  const end = hook.callbackNode.range().end.index;
  return [span(hook.callbackNode, end, end, `, ${list}`)];
}

// ---- Static properties ----------------------------------------------------------------

/** `Name.<property> = …` statements in the component's file. */
function staticAssignments(component: Component, property: string): SgNode[] {
  if (!component.name) return [];
  const root = component.node.getRoot().root();
  return root.findAll({ rule: { kind: "expression_statement" } }).filter((statement) => {
    const assignment = namedChildren(statement)[0];
    const left = assignment?.is("assignment_expression") ? assignment.field("left") : null;
    return (
      left?.is("member_expression") &&
      left.field("object")?.text() === component.name &&
      left.field("property")?.text() === property
    );
  });
}

/**
 * Remove `Component.propTypes = …` (and a class's `static propTypes`). Pair
 * with `pruneImports` to drop an unused `prop-types` import.
 */
export function removePropTypes(component: Component): CommitChange[] {
  const edits: Edit[] = staticAssignments(component, "propTypes").map((statement) => remove(statement));
  if (component.kind === "class") {
    for (const field of findKinds(component.functionNode, ["public_field_definition", "field_definition"])) {
      if (/^static\s+propTypes\b/.test(field.text())) edits.push(remove(field));
    }
  }
  return edits;
}

// ---- Imports ---------------------------------------------------------------------

/**
 * `edits` plus the removal of imports from React's modules (and
 * `prop-types`) that nothing uses once they apply. Run it last, on the
 * file's root, and commit what it returns. An import that another edit
 * changes (`ensureImport` adding a name to it) is rewritten whole, so the
 * two never overlap.
 *
 * ```ts
 * const edits = findComponents(root).flatMap(removePropTypes);
 * commitChanges(pruneImports(root, edits));
 * ```
 */
export function pruneImports(root: SgNode, edits: readonly CommitChange[]): CommitChange[] {
  const file = root.getRoot().filename();
  const isMine = (edit: CommitChange): edit is Edit => {
    if (!("startPos" in edit)) return false;
    const owner = editFile(edit);
    return owner === undefined || owner === file || file.endsWith(`/${owner}`);
  };
  const same = edits.filter(isMine);
  const after = root.edited(same);
  const used = usedNames(after);
  const shift = (edit: Edit) => edit.insertedText.length - (edit.endPos - edit.startPos);

  const kept: CommitChange[] = [...edits];
  const result: CommitChange[] = [];
  for (const statement of pruneable(root)) {
    const { start, end } = { start: statement.range().start.index, end: statement.range().end.index };
    const inner = same.filter((edit) => edit.startPos >= start && edit.endPos <= end);
    if (!inner.length) {
      result.push(...removals(statement, used));
      continue;
    }
    // Rewrite the statement from the edited file, pruned there.
    const before = same.filter((edit) => edit.endPos <= start && !(edit.startPos === start && edit.endPos === start)).reduce((sum, edit) => sum + shift(edit), 0);
    const from = start + before;
    const to = end + before + inner.reduce((sum, edit) => sum + shift(edit), 0);
    // An import ensureImport added right after this one is in the span too.
    const targets = pruneable(after).filter((node) => node.range().start.index >= from && node.range().end.index <= to);
    if (!targets.length) throw new Error(`${at(statement)}: pruneImports could not find this import after the edits`);
    const pruned = targets.flatMap((target) => removals(target, used));
    const text = pruned.length ? after.edited(pruned).text() : after.text();
    const rewritten = text.slice(from, to + text.length - after.text().length);
    for (const edit of inner) kept.splice(kept.indexOf(edit), 1);
    result.push(rewritten.trim() ? span(statement, start, end, rewritten) : remove(statement));
  }
  return [...kept, ...result];
}

function usedNames(root: SgNode): Set<string> {
  return new Set(
    findKinds(root, ["identifier", "type_identifier"])
      .filter((node) => !node.ancestors().some((a) => a.is("import_statement")))
      .map((node) => node.text()),
  );
}

/** Imports from React's modules and `prop-types` that bind names. */
function pruneable(root: SgNode): SgNode[] {
  const modules = [...REACT_MODULES, "prop-types"];
  return root
    .findAll({ rule: { kind: "import_statement" } })
    .filter((statement) => modules.includes(unquote(statement.field("source")?.text() ?? "")) && importLocals(statement).length > 0);
}

/** Remove `statement`, or its specifiers, where nothing uses what they bind. */
function removals(statement: SgNode, used: Set<string>): Edit[] {
  const locals = importLocals(statement);
  const unused = locals.filter((local) => !used.has(local.text()));
  if (unused.length === locals.length) return [remove(statement)];
  return unused.map((local) => remove(local.parent()?.is("import_specifier") ? local.parent()! : local));
}

function editFile(edit: Edit): string | undefined {
  return (edit as unknown as { __codemodFile?: string }).__codemodFile;
}

function importLocals(statement: SgNode): SgNode[] {
  const clause = statement.find({ rule: { kind: "import_clause" } });
  if (!clause) return [];
  const locals: SgNode[] = [];
  for (const child of namedChildren(clause)) {
    if (child.is("identifier")) locals.push(child);
    else if (child.is("namespace_import")) locals.push(...child.findAll({ rule: { kind: "identifier" } }));
    else if (child.is("named_imports")) {
      for (const specifier of namedChildren(child)) {
        locals.push(specifier.field("alias") ?? specifier.field("name")!);
      }
    }
  }
  return locals;
}

