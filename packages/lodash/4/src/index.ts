/** Loads and direct calls of Lodash 4 and its separately packaged methods. */
import type { SgNode as Node } from "codemod/ast-grep";
import {
  findImports, findRequires, type ImportFact, type RequireCall,
} from "@codemod-models/js-modules-1";

export type Method = "map" | "filter" | "find" | "includes" | "assign" | "keys" | "values";
const METHODS = new Set<string>(["map", "filter", "find", "includes", "assign", "keys", "values"]);

type BindingForm = "default-import" | "const-require" | "other";
export interface LodashBinding {
  node: Node;
  module: string;
  /** The individually packaged method, or null for the root package. Not limited to native candidates. */
  member: string | null;
  method: Method | null;
  form: BindingForm;
  local: Node | null;
  load: ImportFact | RequireCall;
  calls: LodashCall[];
  /** Same-spelled nodes other than direct calls, including possible shadow declarations. */
  otherUses: Node[];
}

export interface LodashCall {
  node: Node;
  callee: Node;
  args: Node[];
  optional: boolean;
  typeArguments: boolean;
  comments: boolean;
}

function* walk(root: Node): Iterable<Node> {
  const pending = [root];
  while (pending.length) {
    const node = pending.pop()!;
    yield node;
    const children = node.children();
    for (let i = children.length - 1; i >= 0; i--) pending.push(children[i]);
  }
}

function comments(node: Node): boolean {
  for (const child of walk(node)) if (child.kind() === "comment") return true;
  return false;
}

function same(a: Node | null, b: Node): boolean {
  return !!a && a.range().start.index === b.range().start.index && a.range().end.index === b.range().end.index;
}

function binding(load: ImportFact | RequireCall): LodashBinding | null {
  const mod = load.specifier;
  if (!mod) return null;
  if (!/^(?:lodash(?:-es)?$|lodash(?:-es)?\/|lodash\.[a-z])/.test(mod)) return null;
  const member = /^(?:lodash(?:-es)?\/([a-zA-Z]\w*)(?:\.js)?|lodash\.([a-z]\w*))$/.exec(mod);
  const name = member?.[1] ?? member?.[2] ?? null;
  let form: BindingForm = "other";
  let local: Node | null = null;
  let node: Node;
  if ("statement" in load) {
    node = load.statement;
    if (load.topLevel && load.form === "binding" && load.declarationKind === "const" &&
        load.argument?.kind() === "string" && !load.shadowed && !load.optional && !comments(node) &&
        node.children().filter((n) => n.isNamed()).length === 1 && !load.node.parent()?.field("type") &&
        !load.node.children().some((n) => n.kind() === "type_arguments")) {
      form = "const-require";
      local = load.binding;
    }
  } else {
    node = load.node;
    const clause = node.children().find((n) => n.kind() === "import_clause");
    if (node.parent()?.kind() === "program" && load.form === "static" && load.default &&
        !load.named.length && !load.namespace && !load.typeOnly && !load.attributes && !comments(node) &&
        node.children().filter((n) => n.isNamed()).length === 2) {
      const parts = clause?.children().filter((n) => n.isNamed());
      if (parts?.length === 1 && parts[0].kind() === "identifier") {
        form = "default-import";
        local = parts[0];
      }
    }
  }
  return { node, module: mod, member: name, method: name && METHODS.has(name) ? name as Method : null,
    form, local, load, calls: [], otherUses: [] };
}

export interface LodashFile {
  bindings: LodashBinding[];
  /** `eval`, `with`, escaped identifiers or parse errors make name accounting unreliable. */
  opaqueSyntax: boolean;
  /** Any identifier called `Object`: conservatively disallow introducing `Object.*`. */
  objectReference: boolean;
  /** Some `require` reference is not a plain call callee; don't assume CommonJS's loader. */
  nonCallRequire: boolean;
}

const REFERENCES = new Set([
  "identifier", "type_identifier", "shorthand_property_identifier", "shorthand_property_identifier_pattern",
  "jsx_identifier",
]);

function directCall(node: Node): Node | null {
  const parent = node.parent();
  return parent?.kind() === "call_expression" && same(parent.field("function"), node) ? parent : null;
}

/** Inspect a program once. Uses are file-local and conservative: a same-spelled shadow blocks rewriting. */
export function inspect(root: Node): LodashFile {
  const bindings = [...findImports(root), ...findRequires(root)].flatMap((load) => {
    const item = binding(load);
    return item ? [item] : [];
  }).sort((a, b) => a.load.node.range().start.index - b.load.node.range().start.index);
  const byLocal = new Map<string, LodashBinding[]>();
  for (const item of bindings) {
    if (!item.local) continue;
    const name = item.local.text();
    const sameName = byLocal.get(name) ?? [];
    sameName.push(item);
    byLocal.set(name, sameName);
  }
  let opaqueSyntax = false;
  let objectReference = false;
  let nonCallRequire = false;
  for (const node of walk(root)) {
    if (node.kind() === "ERROR" || node.kind() === "with_statement") opaqueSyntax = true;
    if (!REFERENCES.has(node.kind())) continue;
    const name = node.text();
    if (name === "eval" || name.includes("\\")) opaqueSyntax = true;
    if (name === "Object") objectReference = true;
    if (name === "require" && !directCall(node)) nonCallRequire = true;
    for (const item of byLocal.get(name) ?? []) {
      if (same(item.local, node)) continue;
      const call = directCall(node);
      const args = call?.field("arguments");
      // Tagged templates share call_expression in some grammars, but are not argument lists.
      if (!call || args?.kind() !== "arguments") {
        item.otherUses.push(node);
        continue;
      }
      item.calls.push({
        node: call,
        callee: node,
        args: args.children().filter((arg) => arg.isNamed() && arg.kind() !== "comment"),
        optional: call.children().some((n) => n.kind() === "optional_chain" || n.kind() === "?."),
        typeArguments: !!call.field("type_arguments") || call.children().some((n) => n.kind() === "type_arguments"),
        comments: comments(call),
      });
    }
  }
  return { bindings, opaqueSyntax, objectReference, nonCallRequire };
}

/** Why the load's calls can't be considered in isolation. A null result is not proof any call can move. */
export function bindingBlocker(file: LodashFile, item: LodashBinding): string | null {
  if (item.form === "other") return "load-form";
  if (!item.method) return "method";
  if (file.opaqueSyntax) return "opaque-file";
  if (item.local?.text() === "Object" || item.local?.text() === "require") return "reserved-local";
  if (item.form === "const-require" && file.nonCallRequire) return "ambiguous-require";
  if (item.otherUses.length) return "other-uses";
  if (!item.calls.length) return "unused";
  return null;
}
