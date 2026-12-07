/**
 * Engine half of the receiver-method filter. Called from a workflow step. `types(lang)` and
 * `symbols(lang).definition` say what the receiver is; a class or interface of this repository is
 * dropped, a modeled library type is classified (or left unconfirmed when the method is not in
 * the facts), and a type that does not resolve is left as the inventory already reported it.
 * A lookup that throws is "not resolved".
 */
import type { SgNode, SgRoot } from "codemod/ast-grep";
import { callGraph, resolveExport, symbols, types } from "codemod/semantic";
import type { LibrarySecurity } from "@codemod-models/security-facts-1";
import type { PyScan } from "./python.ts";
import { buildDeclaredUse, isReceiverMethod, matchDeclared, modeledModule, receiverAction, type ReceiverKind } from "./receivers.ts";

type Lang = "typescript" | "tsx" | "javascript" | "python";

const TYPE_DECL = new Set([
  "class_declaration", "abstract_class_declaration", "class", "interface_declaration", "type_alias_declaration", "enum_declaration",
  "class_definition",
]);

interface Resolved {
  kind: ReceiverKind;
  typeName: string;
  module: string | null;
}

const unknown = (typeName = ""): Resolved => ({ kind: "unknown", typeName, module: null });

function typeDecl(node: SgNode): SgNode | null {
  return [node, ...node.ancestors()].find((item) => TYPE_DECL.has(String(item.kind()))) ?? null;
}

/** The definition is the class, interface or type alias itself, not a use inside one. */
function definesType(node: SgNode): boolean {
  const decl = typeDecl(node);
  if (!decl) return false;
  const name = decl.field("name");
  if (!name) return node.equals(decl);
  return node.equals(name) || node.equals(decl) || (node.text() === name.text() && node.range().start.line === name.range().start.line);
}

function moduleText(node: SgNode): string | null {
  const stmt = [node, ...node.ancestors()].find((item) => /import_statement|import_from_statement|import_declaration/.test(String(item.kind())));
  if (!stmt) return null;
  const source = stmt.field("source") ?? stmt.field("module_name");
  if (source) {
    const text = source.text().replace(/^['"]|['"]$/g, "");
    if (text && !text.startsWith(".")) return text;
    if (text) return text;
  }
  const flat = stmt.text().replace(/\s+/g, " ");
  return /^from\s+(\S+)\s+import\b/.exec(flat)?.[1] ?? /from\s+['"]([^'"]+)['"]/.exec(flat)?.[1] ?? /^import\s+([^\s,]+)/.exec(flat)?.[1]?.split(" as ")[0] ?? null;
}

function exportedName(node: SgNode): string | null {
  const spec = [node, ...node.ancestors()].find((item) => item.kind() === "import_specifier" || item.kind() === "aliased_import");
  return spec?.field("name")?.text() ?? node.field("name")?.text() ?? null;
}

const namedChild = (node: SgNode | null | undefined) => node?.children().find((item) => item.isNamed()) ?? null;
const fnKind = /^(function_declaration|function_definition|function_expression|function_signature|method_definition|arrow_function|generator_function_declaration)$/;

function annotationOf(decl: SgNode | null | undefined): SgNode | null {
  return decl?.field("type") ?? decl?.children().find((child) => child.kind() === "type_annotation" || child.kind() === "type") ?? null;
}

function member(fn: SgNode | null): { object: SgNode; method: string } | null {
  if (!fn) return null;
  if (fn.kind() === "member_expression" || fn.kind() === "attribute") {
    const object = fn.field("object");
    const method = (fn.field("property") ?? fn.field("attribute"))?.text();
    if (object && method && /^[A-Za-z_][\w]*$/.test(method)) return { object, method };
  }
  return null;
}

/** Kinds for this language only. A 2.1 rule that names a kind the language does not have is rejected, and that rejection used to skip the whole file. */
function declKinds(language: Lang): string[] {
  return language === "python"
    ? ["class_definition"]
    : ["class_declaration", "abstract_class_declaration", "interface_declaration", "enum_declaration"];
}

function sameFileClass(tree: SgRoot, name: string, language: Lang): boolean {
  const root = tree.root();
  return declKinds(language).some((kind) => {
    try {
      return root.findAll({ rule: { kind } }).some((node) => node.field("name")?.text() === name);
    } catch {
      return false;
    }
  });
}

function definitionOf(ident: SgNode, language: Lang) {
  try { return symbols(language).definition.get(ident)?.[0]; }
  catch { return undefined; }
}

/** Follow only the outer type. A modeled name inside a union or a generic argument is not proof. */
function typeNode(node: SgNode | null, libraries: readonly LibrarySecurity[], language: Lang, depth: number, awaited = false): Resolved {
  if (!node || depth >= 10) return unknown();
  if (node.kind() === "type_annotation" || node.kind() === "type" || node.kind() === "parenthesized_type") {
    return typeNode(namedChild(node), libraries, language, depth + 1, awaited);
  }
  if (node.kind() === "generic_type") {
    const name = node.field("name") ?? namedChild(node);
    if (awaited && name?.text() === "Promise" && !definitionOf(name, language)) {
      return typeNode(namedChild(node.field("type_arguments")), libraries, language, depth + 1);
    }
    return typeNode(name, libraries, language, depth + 1);
  }
  if (node.kind() === "nested_type_identifier" || node.kind() === "attribute" || node.kind() === "member_expression") {
    const object = node.field("module") ?? node.field("object");
    const name = node.field("name") ?? node.field("attribute") ?? node.field("property");
    if (!object || !name) return unknown();
    const root = object.text().split(".")[0]!;
    const id = object.kind() === "identifier" ? object : object.findAll({ rule: { kind: "identifier" } }).find((item) => item.text() === root);
    const def = id ? definitionOf(id, language) : undefined;
    const module = def && moduleText(def.node);
    if (!module || !modeledModule(module, libraries)) return unknown();
    const tail = object.text().split(".").slice(1);
    return { kind: "modeled", typeName: name.text(), module: [module, ...tail].join(".") };
  }
  if (!["identifier", "type_identifier"].includes(String(node.kind()))) return unknown();
  return kindOfName(node, libraries, language, depth, awaited);
}

/** Where a type name is declared: follow aliases before deciding it belongs to the repository. */
function kindOfName(ident: SgNode, libraries: readonly LibrarySecurity[], language: Lang, depth = 0, awaited = false): Resolved {
  const written = ident.text();
  if (depth >= 10) return unknown(written);
  const def = definitionOf(ident, language);
  if (!def) return sameFileClass(ident.getRoot(), written, language) ? { kind: "local", typeName: written, module: null } : unknown(written);
  const fromDefinition = (node: SgNode): Resolved | null => {
    const decl = typeDecl(node);
    if (decl?.kind() === "type_alias_declaration" && definesType(node)) {
      return typeNode(decl.field("value"), libraries, language, depth + 1, awaited);
    }
    if (definesType(node)) return { kind: "local", typeName: written, module: null };
    if (language === "python") {
      const assignment = [node, ...node.ancestors()].find((item) => item.kind() === "assignment");
      if (assignment?.field("left")?.text() === written) {
        return typeNode(assignment.field("right"), libraries, language, depth + 1, awaited);
      }
    }
    return null;
  };
  if (def.kind !== "import") {
    const resolved = fromDefinition(def.node);
    if (resolved) return resolved;
  }
  const module = moduleText(def.node);
  const typeName = exportedName(def.node) ?? written;
  if (module && modeledModule(module, libraries)) return { kind: "modeled", typeName, module };
  if (module && /^[./]/.test(module)) {
    try {
      const landed = resolveExport(ident, module, typeName);
      if (!landed) return unknown(typeName);
      if (landed.kind !== "import") {
        const resolved = fromDefinition(landed.node);
        if (resolved) return resolved;
      }
      const again = moduleText(landed.node);
      if (again && modeledModule(again, libraries)) return { kind: "modeled", typeName: exportedName(landed.node) ?? typeName, module: again };
    } catch {
      return unknown(typeName);
    }
  }
  return unknown(typeName);
}

function typeStringKind(text: string, libraries: readonly LibrarySecurity[]): Resolved | null {
  const match = /^import\(["']([^"']+)["']\)\.([A-Za-z_$][\w$]*)$/.exec(text.trim());
  if (!match || !modeledModule(match[1]!, libraries)) return null;
  return { kind: "modeled", typeName: match[2]!, module: match[1]! };
}

/** The receiver of one method call. Unknown when neither the annotation nor the checker says. */
function resolveObject(object: SgNode, libraries: readonly LibrarySecurity[], language: Lang, depth = 0, awaited = false): Resolved {
  if (depth >= 10) return unknown();
  const resolve = (node: SgNode | null, awaitResult = awaited) =>
    node ? resolveObject(node, libraries, language, depth + 1, awaitResult) : unknown();
  const typed = (node: SgNode | null) => typeNode(node, libraries, language, depth + 1, awaited);
  if (object.kind() === "this" || object.text() === "self") {
    const cls = object.ancestors().find((node) => TYPE_DECL.has(String(node.kind())));
    return cls ? { kind: "local", typeName: cls.field("name")?.text() ?? "this", module: null } : unknown();
  }
  if (object.kind() === "await_expression" || object.kind() === "await") return resolve(namedChild(object), true);
  if (object.kind() === "parenthesized_expression") return resolve(namedChild(object));
  if (object.kind() === "new_expression") return typed(object.field("constructor"));
  let declared: Resolved | null = null;
  if (object.kind() === "call" || object.kind() === "call_expression") {
    const callee = object.field("function");
    if (language === "python") {
      const ctor = typed(callee);
      const declaredTypes = ctor.module ? modeledModule(ctor.module, libraries)?.types : undefined;
      if (ctor.kind === "local" || (declaredTypes && Object.values(declaredTypes).some((names) => names.includes(ctor.typeName)))) return ctor;
    }
    const def = callee ? definitionOf(callee, language)?.node : null;
    const fnOf = (node: SgNode) => [node, ...node.ancestors()].find((ancestor) => fnKind.test(String(ancestor.kind())));
    const owner = def ? fnOf(def) : null;
    const fn = owner && def && (owner.equals(def) || owner.field("name")?.equals(def)) ? owner : null;
    const returned = fn?.field("return_type");
    if (returned) declared = typed(returned);
    else if (callee?.kind() === "member_expression" || callee?.kind() === "attribute") {
      try {
        const edges = callGraph(language).callees.get(object) ?? [];
        // A union/interface with multiple possible implementations is not one type.
        if (edges.length === 1) {
          const target = fnOf(edges[0]!.node);
          if (target?.field("return_type")) declared = typed(target.field("return_type"));
        }
      } catch { /* checker fallback below */ }
    }
  } else if (object.kind() === "identifier" || object.kind() === "member_expression" || object.kind() === "attribute") {
    const id = object.kind() === "identifier" ? object : object.field("property") ?? object.field("attribute");
    const def = id ? definitionOf(id, language) : undefined;
    if (def?.kind !== "import" && def && definesType(def.node)) return { kind: "local", typeName: id!.text(), module: null };
    const decl = def && [def.node, ...def.node.ancestors()].find((node) => /parameter|variable_declarator|assignment|field_definition/.test(String(node.kind())));
    const annotation = annotationOf(decl);
    if (annotation) declared = typed(annotation);
    else if (decl) {
      const init = decl.field("value") ?? decl.field("right");
      if (init && !init.equals(object)) declared = resolve(init);
    } else if (!def && object.kind() === "identifier") {
      const fn = object.ancestors().find((node) => fnKind.test(String(node.kind())));
      const param = fn?.field("parameters")?.children().find((node) =>
        (node.field("pattern") ?? node.field("name") ?? namedChild(node) ?? node).text() === object.text());
      if (param) declared = typed(annotationOf(param));
    }
  }
  if (declared && declared.kind !== "unknown") return declared;
  try {
    const text = types(language).typeOf.get(object);
    return (text ? typeStringKind(text, libraries) : null) ?? unknown();
  } catch {
    return unknown();
  }
}

interface MethodScan {
  uses: { line: number; callee?: string | null; api?: string; resolution?: { via?: string } }[];
  lookalikes?: { line: number; name: string }[];
  models?: string[];
}

function dropLookalike(scan: MethodScan, line: number, method: string) {
  if (scan.lookalikes) scan.lookalikes = scan.lookalikes.filter((item) => !(item.line === line && item.name === method));
}

function hasUse(scan: MethodScan, line: number, method: string): boolean {
  return scan.uses.some((use) => use.line === line && (use.callee === method || String(use.api ?? "").endsWith(`.${method}`)));
}

/**
 * One file's method calls. Local receivers are removed (lookalike and a declared-type use).
 * A modeled type with a fact becomes a finding if the inventory did not already record it.
 * Anything unresolved is not touched.
 */
async function apply(root: SgNode, scan: MethodScan, libraries: readonly LibrarySecurity[], language: Lang): Promise<void> {
  const file = root.getRoot().relativeFilename();
  let calls: SgNode[] = [];
  let properties: SgNode[] = [];
  try {
    calls = root.findAll({ rule: { kind: language === "python" ? "call" : "call_expression" } });
    const names = new Set(libraries.flatMap((lib) => (lib.crypto ?? [])
      .filter((op) => op.access === "property").map((op) => op.api.split(".").at(-1))));
    if (language !== "python" && names.size) {
      properties = root.findAll({ rule: { kind: "member_expression" } })
        .filter((node) => names.has(node.field("property")?.text()) && !node.parent()?.field("function")?.equals(node));
    }
  } catch {
    return;
  }
  const methods = new Map<string, boolean>();
  for (const call of [...calls, ...properties]) {
    const property = call.kind() === "member_expression";
    const parts = member(property ? call : call.field("function"));
    if (!parts) continue;
    if (!property) {
      if (!methods.has(parts.method)) methods.set(parts.method, isReceiverMethod(parts.method, libraries));
      if (!methods.get(parts.method)) continue;
    }
    const line = call.range().start.line + 1;
    let resolved: Resolved;
    try {
      resolved = resolveObject(parts.object, libraries, language);
    } catch {
      continue;
    }
    const hit = resolved.kind === "modeled" ? matchDeclared(libraries, resolved.typeName, parts.method, resolved.module) : null;
    if (property ? hit?.op.access !== "property" : hit?.op.access === "property") continue;
    const action = receiverAction(resolved.kind, Boolean(hit));
    if (action === "unchanged" || action === "unconfirmed") continue;
    if (action === "drop") {
      dropLookalike(scan, line, parts.method);
      scan.uses = scan.uses.filter((use) => !(use.line === line && use.resolution?.via === "declared-type" && (use.callee === parts.method || String(use.api ?? "").endsWith(`.${parts.method}`))));
      continue;
    }
    dropLookalike(scan, line, parts.method);
    if (!hit || hasUse(scan, line, parts.method)) continue;
    const fn = call.ancestors().find((node) => /function_declaration|function_definition|function|method_definition|arrow_function/.test(String(node.kind())));
    scan.uses.push(buildDeclaredUse(file, line, parts.method, hit, fn?.field("name")?.text() ?? null, line));
    if (scan.models && !scan.models.includes(hit.library.library.name)) scan.models.push(hit.library.library.name);
  }
}

/** JavaScript and TypeScript: after `cryptoInventory().scan`. */
export async function applyJsReceivers(root: SgNode, scan: MethodScan, libraries: readonly LibrarySecurity[], language: Lang): Promise<void> {
  if (language === "python") return;
  await apply(root, scan, libraries, language);
}

/** Python: after `classifyExtracted`, so a same-file annotation is already a use and is not added twice. */
export async function applyPyReceivers(root: SgNode, scan: PyScan, libraries: readonly LibrarySecurity[]): Promise<void> {
  await apply(root, scan, libraries, "python");
}

/** Seed Python result chains from the same semantic receiver proof as the post-scan filter. */
export function pyDeclaredMethod(object: SgNode, method: string, libraries: readonly LibrarySecurity[]): string | null {
  const type = resolveObject(object, libraries, "python");
  return type.kind === "modeled" ? matchDeclared(libraries, type.typeName, method, type.module)?.fullPath ?? null : null;
}
