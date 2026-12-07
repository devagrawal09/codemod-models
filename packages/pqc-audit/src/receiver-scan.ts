/**
 * Engine half of the receiver-method filter. Called from a workflow step. `types(lang)` and
 * `symbols(lang).definition` say what the receiver is; a class or interface of this repository is
 * dropped, a modeled library type is classified (or left unconfirmed when the method is not in
 * the facts), and a type that does not resolve is left as the inventory already reported it.
 * A lookup that throws is "not resolved".
 */
import type { SgNode, SgRoot } from "codemod/ast-grep";
import { resolveExport, symbols, types } from "codemod/semantic";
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

function typeIdent(decl: SgNode | null | undefined): SgNode | null {
  if (!decl) return null;
  const annotation = decl.field("type") ?? decl.children().find((child) => child.kind() === "type_annotation" || child.kind() === "type");
  if (!annotation) return null;
  const ids = annotation.findAll({ rule: { any: [{ kind: "type_identifier" }, { kind: "identifier" }] } });
  return ids.at(-1) ?? null;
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

/** Where a type name is declared: a class of this repository, a modeled library, or not resolved. */
function kindOfName(ident: SgNode, libraries: readonly LibrarySecurity[], language: Lang): Resolved {
  const written = ident.text();
  let def: { node: SgNode; kind: string } | undefined;
  try {
    def = symbols(language).definition.get(ident)?.[0];
  } catch {
    def = undefined;
  }
  if (!def) return sameFileClass(ident.getRoot(), written, language) ? { kind: "local", typeName: written, module: null } : unknown(written);
  if (def.kind !== "import" && definesType(def.node)) return { kind: "local", typeName: def.node.field("name")?.text() ?? written, module: null };
  const alias = typeDecl(def.node);
  if (alias?.kind() === "type_alias_declaration") {
    const inner = alias.field("value")?.find({ rule: { any: [{ kind: "type_identifier" }, { kind: "identifier" }] } });
    if (inner && inner.text() !== written) return kindOfName(inner, libraries, language);
    return { kind: "local", typeName: written, module: null };
  }
  const module = moduleText(def.node);
  const typeName = exportedName(def.node) ?? written;
  if (module && modeledModule(module, libraries)) return { kind: "modeled", typeName, module };
  if (module && /^[./]/.test(module)) {
    try {
      const landed = resolveExport(ident, module, typeName);
      if (!landed) return unknown(typeName);
      if (definesType(landed.node) && landed.kind !== "import") return { kind: "local", typeName, module: null };
      const again = moduleText(landed.node);
      if (again && modeledModule(again, libraries)) return { kind: "modeled", typeName: exportedName(landed.node) ?? typeName, module: again };
      if (landed.kind === "local" || landed.kind === "external") return { kind: "local", typeName, module: null };
    } catch {
      return unknown(typeName);
    }
    return unknown(typeName);
  }
  if ((def.kind === "local" || def.kind === "external") && definesType(def.node)) return { kind: "local", typeName, module: null };
  return unknown(typeName);
}

function typeStringKind(text: string, libraries: readonly LibrarySecurity[]): Resolved | null {
  const imported = /import\(["']([^"']+)["']\)/.exec(text)?.[1];
  if (imported && modeledModule(imported, libraries)) {
    const typeName = text.split(".").pop()?.replace(/[^A-Za-z0-9_].*$/, "") ?? "";
    return typeName ? { kind: "modeled", typeName, module: imported } : null;
  }
  return null;
}

/** The receiver of one method call. Unknown when neither the checker nor the definition says. */
function resolveObject(object: SgNode, libraries: readonly LibrarySecurity[], language: Lang): Resolved {
  if (object.kind() === "this" || object.text() === "self" || object.text() === "this") {
    const cls = object.ancestors().find((node) => TYPE_DECL.has(String(node.kind())));
    return cls ? { kind: "local", typeName: cls.field("name")?.text() ?? "this", module: null } : unknown("this");
  }
  if (object.kind() === "new_expression") {
    const ctor = object.field("constructor");
    const name = ctor?.kind() === "identifier" ? ctor : ctor?.find({ rule: { kind: "identifier" } });
    return name ? kindOfName(name, libraries, language) : unknown();
  }
  const ident = object.kind() === "identifier" ? object : null;
  if (!ident) return unknown();
  try {
    const text = types(language).typeOf.get(object) ?? types(language).typeOf.get(ident);
    const hinted = text ? typeStringKind(text, libraries) : null;
    if (hinted) return hinted;
  } catch {
    // The checker is off (no typescript in the target, or ty). The definition still answers.
  }
  let def: { node: SgNode; kind: string } | undefined;
  try {
    def = symbols(language).definition.get(ident)?.[0];
  } catch {
    return unknown(ident.text());
  }
  if (!def) return sameFileClass(ident.getRoot(), ident.text(), language) ? { kind: "local", typeName: ident.text(), module: null } : unknown(ident.text());
  if (def.kind !== "import" && definesType(def.node)) return { kind: "local", typeName: ident.text(), module: null };
  const chain = [def.node, ...def.node.ancestors()];
  const annotated = chain.find((node) => /parameter|typed_parameter|typed_default_parameter|variable_declarator|assignment/.test(String(node.kind())));
  const named = typeIdent(annotated);
  if (named) {
    const kind = kindOfName(named, libraries, language);
    if (kind.kind !== "unknown") return kind;
  }
  const init = annotated?.field("value") ?? annotated?.field("right");
  if (init?.kind() === "new_expression") {
    const ctor = init.field("constructor");
    const name = ctor?.kind() === "identifier" ? ctor : ctor?.find({ rule: { kind: "identifier" } });
    if (name) {
      const kind = kindOfName(name, libraries, language);
      if (kind.kind !== "unknown") return kind;
    }
  }
  if (init?.kind() === "call") {
    const ctor = init.field("function");
    if (ctor?.kind() === "identifier") {
      const kind = kindOfName(ctor, libraries, language);
      if (kind.kind !== "unknown") return kind;
    }
  }
  // The definition did not say. Read the parameter annotation in the enclosing function.
  const fn = ident.ancestors().find((node) => /function_declaration|function_definition|function|method_definition|arrow_function/.test(String(node.kind())));
  const params = fn?.field("parameters");
  for (const param of params?.children() ?? []) {
    const pattern = param.field("pattern") ?? param.field("name");
    if (pattern?.text() !== ident.text() && !new RegExp(`^${ident.text()}\\b`).test(param.text().trim())) continue;
    const named = typeIdent(param);
    if (!named) continue;
    const kind = kindOfName(named, libraries, language);
    if (kind.kind !== "unknown") return kind;
    if (sameFileClass(ident.getRoot(), named.text(), language)) return { kind: "local", typeName: named.text(), module: null };
  }
  // `const key = new Ticket()` in the same function, when the definition edge is missing.
  let decls: SgNode[] = [];
  try {
    decls = fn?.findAll({ rule: { kind: "variable_declarator" } }) ?? [];
  } catch {
    decls = [];
  }
  for (const decl of decls) {
    if (decl.field("name")?.text() !== ident.text() || decl.range().start.line > ident.range().start.line) continue;
    const init = decl.field("value");
    const ctor = init?.kind() === "new_expression" ? init.field("constructor") : null;
    const name = ctor?.kind() === "identifier" ? ctor : ctor?.find({ rule: { kind: "identifier" } });
    if (!name) continue;
    const kind = kindOfName(name, libraries, language);
    if (kind.kind !== "unknown") return kind;
    if (sameFileClass(ident.getRoot(), name.text(), language)) return { kind: "local", typeName: name.text(), module: null };
  }
  return unknown(ident.text());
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
