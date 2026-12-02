import { code, ensureImport, remove, replace } from "codemod/ast-edit";
import type { SgNode } from "codemod/ast-grep";
import type { CommitChange } from "codemod/workflow";
import { insertAt, removeProperty, setProperty } from "./edit.ts";
import {
  isAuthInstance, pluginsOfOwner, type ApiCall, type AuthClient, type AuthInstance, type ClientCall, type Plugin, type Role, type AccessControl,
} from "./read.ts";
import { propertyOf, propertyValue, stringValue, unwrap, where } from "./syntax.ts";

type Owner = { node: SgNode; optionsNode: SgNode | null };

function describe(owner: Owner): string {
  if (isAuthInstance(owner.node)) return `the betterAuth() at ${where(owner.node)}`;
  if (owner.node.kind() === "call_expression") return `the ${owner.node.field("function")?.text()}() at ${where(owner.node)}`;
  return `the options at ${where(owner.node)}`;
}

function optionsOrThrow(owner: Owner, helper: string): SgNode {
  if (owner.optionsNode) return owner.optionsNode;
  throw new Error(`${helper}: ${describe(owner)} has no inline options object`);
}

/** Appends `item` (code) to an array literal, on its own line in a multiline array. */
function appendToArray(array: SgNode, item: string): CommitChange[] {
  const items = array.children().filter((c) => c.isNamed() && c.kind() !== "comment");
  const last = items.at(-1);
  if (!last) return [replace(array, code(`[${item}]`))];
  if (!array.text().includes("\n")) return [insertAt(last, last.range().end.index, `, ${item}`)];
  const indent = " ".repeat(last.range().start.column);
  const comma = last.next();
  if (comma?.text() === ",") return [insertAt(comma, comma.range().end.index, `\n${indent}${item},`)];
  return [insertAt(last, last.range().end.index, `,\n${indent}${item}`)];
}

/**
 * Sets the option at a dotted path (`session.cookieCache.maxAge`) to `value`
 * (code), creating the objects on the way. Throws when a step of the path
 * holds something other than an object literal.
 */
export function setOption(owner: Owner, path: string, value: string): CommitChange[] {
  let object = optionsOrThrow(owner, `setOption('${path}')`);
  const keys = path.split(".");
  for (const [i, key] of keys.entries()) {
    if (i === keys.length - 1) return setProperty(object, key, value);
    const next = propertyValue(propertyOf(object, key));
    if (!next) {
      const nested = keys.slice(i + 1).reduceRight((inner, k) => `{ ${k}: ${inner} }`, value);
      return setProperty(object, key, nested);
    }
    const target = unwrap(next);
    if (target.kind() !== "object") {
      throw new Error(`setOption('${path}'): '${keys.slice(0, i + 1).join(".")}' at ${where(next)} is not an object literal`);
    }
    object = target;
  }
  return [];
}

/** Removes the option at a dotted path; nothing when it isn't written. */
export function removeOption(owner: Owner, path: string): CommitChange[] {
  let object: SgNode | null = optionsOrThrow(owner, `removeOption('${path}')`);
  const keys = path.split(".");
  for (const key of keys.slice(0, -1)) {
    const next = propertyValue(propertyOf(object, key));
    object = next && unwrap(next).kind() === "object" ? unwrap(next) : null;
    if (!object) return [];
  }
  return removeProperty(object, keys.at(-1)!);
}

export interface AddPluginOptions {
  /** The plugin's export (`organization`, `twoFactorClient`). */
  name: string;
  /** The module it comes from (`better-auth/plugins`, `@better-auth/sso/client`). */
  from: string;
  /** Its options, as code (`{ teams: { enabled: true } }`). */
  options?: string;
}

/**
 * Adds a plugin to an instance's or client's `plugins`, importing it. Throws
 * when the owner already has it, or `plugins` isn't an array literal.
 */
export function addPlugin(owner: AuthInstance | AuthClient, plugin: AddPluginOptions): CommitChange[] {
  const helper = `addPlugin('${plugin.name}')`;
  const options = optionsOrThrow(owner, helper);
  const existing = pluginsOfOwner(owner).find((p) => p.name === plugin.name && p.module === plugin.from);
  if (existing) throw new Error(`${helper}: ${describe(owner)} already has it at ${where(existing.node)}`);
  const { name, edit } = ensureImport(owner.node, { from: plugin.from, name: plugin.name });
  const call = `${name}(${plugin.options ?? ""})`;
  const plugins = propertyValue(propertyOf(options, "plugins"));
  const changes: CommitChange[] = edit ? [edit] : [];
  if (!plugins) return [...changes, ...setProperty(options, "plugins", `[${call}]`)];
  const array = unwrap(plugins);
  if (array.kind() !== "array") throw new Error(`${helper}: the plugins of ${describe(owner)} at ${where(plugins)} are not an array literal`);
  return [...changes, ...appendToArray(array, call)];
}

/** The import specifier (or default import) that binds `local` in `root`'s file. */
function bindingImport(root: SgNode, local: string): { statement: SgNode; specifier: SgNode | null } | null {
  for (const statement of root.findAll({ rule: { kind: "import_statement" } })) {
    for (const spec of statement.findAll({ rule: { kind: "import_specifier" } })) {
      if ((spec.field("alias") ?? spec.field("name"))?.text() === local) return { statement, specifier: spec };
    }
  }
  return null;
}

/** Whether `local` is used in the file outside `except` and its import. */
function usedElsewhere(root: SgNode, local: string, except: SgNode): boolean {
  return root.findAll({ rule: { kind: "identifier", regex: `^${local.replace(/\$/g, "\\$")}$` } }).some((id) => {
    if (id.ancestors().some((a) => a.kind() === "import_statement")) return false;
    const r = id.range();
    const e = except.range();
    return r.start.index < e.start.index || r.end.index > e.end.index;
  });
}

/** Removes a plugin from its owner's `plugins`, and its import when nothing else in the file uses it. */
export function removePlugin(plugin: Plugin): CommitChange[] {
  const changes: CommitChange[] = [remove(plugin.node)];
  const value = unwrap(plugin.node);
  const callee = value.kind() === "call_expression" ? value.field("function") : value;
  if (callee?.kind() !== "identifier") return changes;
  const root = plugin.node.getRoot().root();
  const binding = bindingImport(root, callee.text());
  if (!binding?.specifier || usedElsewhere(root, callee.text(), plugin.node)) return changes;
  const specifiers = binding.statement.findAll({ rule: { kind: "import_specifier" } });
  const hasDefault = binding.statement.find({ rule: { kind: "import_clause" } })?.children().some((c) => c.kind() === "identifier");
  changes.push(remove(specifiers.length === 1 && !hasDefault ? binding.statement : binding.specifier));
  return changes;
}

/** Renames the endpoint a server API call uses (`auth.api.forgetPassword` → `auth.api.requestPasswordReset`). */
export function renameApiCall(call: ApiCall, endpoint: string): CommitChange[] {
  return [replace(call.endpointNode, endpoint)];
}

/** Renames the last segment of a client call (`authClient.forgetPassword` → `authClient.requestPasswordReset`). Throws for a call through a destructured name. */
export function renameClientCall(call: ClientCall, method: string): CommitChange[] {
  if (!call.methodNode) {
    throw new Error(`renameClientCall('${method}'): the ${call.method}() at ${where(call.node)} calls a destructured name; rename the destructuring instead`);
  }
  return [replace(call.methodNode, method)];
}

function addActions(object: SgNode, resource: string, actions: readonly string[], helper: string): CommitChange[] {
  const existing = propertyValue(propertyOf(object, resource));
  if (!existing) return setProperty(object, resource, `[${actions.map((a) => JSON.stringify(a)).join(", ")}]`);
  const array = unwrap(existing);
  if (array.kind() !== "array") throw new Error(`${helper}: '${resource}' at ${where(existing)} is not an array literal`);
  const items = array.children().filter((c) => c.isNamed() && c.kind() !== "comment");
  const have = new Set(items.map((i) => stringValue(i)).filter((s): s is string => s !== null));
  const missing = actions.filter((a) => !have.has(a));
  if (!missing.length) return [];
  const quote = items[0]?.text()[0] === "'" ? "'" : '"';
  const text = missing.map((a) => `${quote}${a}${quote}`).join(", ");
  const last = items.at(-1);
  if (!last) return [replace(array, code(`[${text}]`))];
  return [insertAt(last, last.range().end.index, `, ${text}`)];
}

/** Lets a role do `actions` on `resource`: adds the missing actions, or the resource. */
export function addPermission(role: Role, resource: string, actions: readonly string[]): CommitChange[] {
  const helper = `addPermission('${resource}')`;
  if (!role.statementsNode) throw new Error(`${helper}: the role at ${where(role.node)} has no inline statements object`);
  return addActions(role.statementsNode, resource, actions, helper);
}

/** Declares `actions` on `resource` in an access control's statement. */
export function addStatement(accessControl: AccessControl, resource: string, actions: readonly string[]): CommitChange[] {
  const helper = `addStatement('${resource}')`;
  if (!accessControl.statementNode) throw new Error(`${helper}: the createAccessControl() at ${where(accessControl.node)} has no statement object literal`);
  return addActions(accessControl.statementNode, resource, actions, helper);
}

