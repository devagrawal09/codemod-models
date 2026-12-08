/**
 * Shared pieces of the checks: what a finding is, which package a path
 * belongs to, and what an identifier or call resolves to.
 */
import type { SgNode } from "codemod/ast-grep";
import { type AnalysisLanguage, symbols } from "codemod/semantic";
import { type PackageInfo, type Packages, packageOf } from "./packages.ts";

let current: AnalysisLanguage = "typescript";

/** Set the language of the file being checked: `tsx` for `.tsx`, else `typescript`. */
export function setLanguage(language: AnalysisLanguage): void {
  current = language;
}

/** The language the lookups use for the file being checked. */
export const lang = (): AnalysisLanguage => current;

/** The rule ids, in Dev's order. */
export type RuleId =
  | "workflow-imports"
  | "no-non-tsdoc-comments"
  | "no-helper-files"
  | "pieces-never-commit"
  | "no-model-cycles"
  | "docker-knows-no-framework"
  | "no-package-manager-logic"
  | "no-direct-formatter"
  | "new-module-layout"
  | "pieces-inside-steps"
  | "model-knows-only-itself";

/** One violation: where, which rule, and a short message. `line` is 1-based. */
export interface Finding {
  file: string;
  line: number;
  rule: RuleId;
  message: string;
  /** A `fix=` param rewrites it. */
  fixable?: boolean;
  /** model-knows-only-itself: the framework it names. */
  framework?: string;
  /** model-knows-only-itself: weak evidence, kept only when the package has strong evidence for `framework`. */
  weak?: boolean;
}

/** What a file is to the checks, from the package it is in (`packages.ts`). */
export interface FileRole {
  /** The package's dir, or null outside one. */
  pkg: string | null;
  /** The package itself. */
  info: PackageInfo | null;
  /** The package is a workflow package (`"kind": "workflow"`, or `-to-` in its name, or a root `workflow.ts`). */
  migration: boolean;
  /** The workflow package's own `workflow.ts`. */
  migrationWorkflow: boolean;
  /** Any `workflow.ts`, examples included. */
  workflowFile: boolean;
  /** Source of a model package: not tests, fixtures, examples or scripts. */
  modelSource: boolean;
  /** Under an `examples/` directory of a model package. */
  example: boolean;
  /** Source of a migration package other than its `workflow.ts`. */
  migrationHelper: boolean;
  /** The package is the docker model (framework `docker`, not a workflow). */
  dockerModel: boolean;
}

/** Path parts that never hold checked source. */
export const SKIPPED_DIRS = ["node_modules", "tests", "test", "__tests__", "fixtures", "dist", ".iso"];

/** Classify a target-relative path. */
export function roleOf(path: string, packages: Packages): FileRole {
  const parts = path.split("/");
  const info = packageOf(path, packages);
  const pkg = info?.dir ?? null;
  const inner = info ? path.slice(info.dir.length + 1).split("/") : [];
  const migration = info?.kind === "workflow";
  const workflowFile = parts.at(-1) === "workflow.ts";
  const example = inner[0] === "examples";
  const skipped = inner.some((part) => SKIPPED_DIRS.includes(part)) || inner[0] === "scripts" || inner[0] === "support";
  return {
    pkg,
    info,
    migration,
    migrationWorkflow: migration && inner.length === 1 && inner[0] === "workflow.ts",
    workflowFile,
    modelSource: pkg !== null && !migration && !example && !skipped,
    example,
    migrationHelper: migration && !(inner.length === 1 && inner[0] === "workflow.ts") && !skipped,
    dockerModel: info !== null && !migration && info.framework === "docker",
  };
}

/** 1-based line of a node. */
export const lineOf = (node: SgNode): number => node.range().start.line + 1;

/** A string literal's value, or null when the node is not a plain string. */
export function stringValue(node: SgNode | null | undefined): string | null {
  if (!node) return null;
  if (node.kind() === "string") return node.text().slice(1, -1);
  if (node.kind() === "template_string" && !node.find({ rule: { kind: "template_substitution" } })) return node.text().slice(1, -1);
  return null;
}

/** A template's or string's literal text, each `${…}` written as `${}`. */
export function literalText(node: SgNode): string {
  if (node.kind() === "string") return node.text().slice(1, -1);
  let text = node.text();
  for (const sub of node.findAll({ rule: { kind: "template_substitution" } })) text = text.replace(sub.text(), "${}");
  return node.kind() === "template_string" ? text.slice(1, -1) : text;
}

/** An import binding: the module it comes from, and the name it has there ("default", "*" for a namespace). */
export interface ImportBinding {
  module: string;
  name: string;
  local: string;
  typeOnly: boolean;
  /** The statement (`import …` or `export … from …`). */
  statement: SgNode;
  /** The specifier node (`a as b`), or the default / namespace binding. */
  specifier: SgNode;
}

/** The import binding a declaration node is, or null: an import specifier, a default or namespace binding, or a re-export specifier. */
export function bindingOf(decl: SgNode): ImportBinding | null {
  let node: SgNode | null = decl;
  if (node.kind() === "identifier" && node.parent()?.kind() === "import_specifier") node = node.parent();
  if (node?.kind() === "identifier" && node.parent()?.kind() === "export_specifier") node = node.parent();
  if (node?.kind() === "identifier" && node.parent()?.kind() === "namespace_import") node = node.parent();
  if (!node) return null;
  const statement = node.ancestors().find((a) => a.kind() === "import_statement" || a.kind() === "export_statement");
  const module = stringValue(statement?.field("source"));
  if (!statement || module === null) return null;
  const typeOnly = /^(import|export)\s+type\b/.test(statement.text());
  if (node.kind() === "import_specifier" || node.kind() === "export_specifier") {
    const name = node.field("name")!.text();
    const local = node.field("alias")?.text() ?? name;
    return { module, name, local, typeOnly: typeOnly || /^type\s/.test(node.text()), statement, specifier: node };
  }
  if (node.kind() === "namespace_import") {
    const local = node.find({ rule: { kind: "identifier" } })?.text() ?? "";
    return { module, name: "*", local, typeOnly, statement, specifier: node };
  }
  if (node.kind() === "identifier" && node.parent()?.kind() === "import_clause") {
    return { module, name: "default", local: node.text(), typeOnly, statement, specifier: node };
  }
  return null;
}

/** Every import binding in a file, by local name: the syntax fallback when `symbols()` finds no definition. */
export function importsByLocal(root: SgNode): Map<string, ImportBinding> {
  const out = new Map<string, ImportBinding>();
  for (const statement of root.findAll({ rule: { kind: "import_statement" } })) {
    for (const spec of statement.findAll({ rule: { any: [{ kind: "import_specifier" }, { kind: "namespace_import" }] } })) {
      const binding = bindingOf(spec);
      if (binding) out.set(binding.local, binding);
    }
    const clause = statement.find({ rule: { kind: "import_clause" } });
    for (const child of clause?.children() ?? []) {
      if (child.kind() !== "identifier") continue;
      const binding = bindingOf(child);
      if (binding) out.set(binding.local, binding);
    }
  }
  return out;
}

/** How a name was resolved: through `symbols().definition`, or through the file's own imports when that found nothing. */
export type ResolvedBy = "symbols" | "syntax";

/** What an identifier means. */
export type Resolved =
  | { kind: "import"; binding: ImportBinding; by: ResolvedBy }
  | { kind: "declaration"; node: SgNode; file: string; by: ResolvedBy }
  | null;

/** Resolve an identifier with `symbols().definition` (aliases and re-exports count), else by the file's imports. */
export function resolveName(ident: SgNode, local: Map<string, ImportBinding>): Resolved {
  if (ident.kind() !== "identifier" && ident.kind() !== "type_identifier") return null;
  const defs = symbols(lang()).definition.get(ident) ?? [];
  for (const def of defs) {
    const binding = bindingOf(def.node) ?? (def.nameNode ? bindingOf(def.nameNode) : null);
    if (binding) return { kind: "import", binding, by: "symbols" };
  }
  if (defs[0]) return { kind: "declaration", node: defs[0].node, file: defs[0].node.getRoot().filename() ?? "", by: "symbols" };
  const binding = local.get(ident.text());
  return binding ? { kind: "import", binding, by: "syntax" } : null;
}

/** What a call's callee means: a module export (with the member called on it, for `files.create`), or a local declaration. */
export interface Callee {
  /** The module and the name it exports, or null when the callee is not an import. */
  module: string | null;
  name: string | null;
  /** `create` in `files.create(…)`; null for a plain call. */
  member: string | null;
  /** The object of a member call, or the identifier called. */
  base: SgNode;
  resolved: Resolved;
}

/** Resolve a call's callee: `f()`, `ns.f()`, `obj.method()`; null for anything else. */
export function calleeOf(call: SgNode, local: Map<string, ImportBinding>): Callee | null {
  const fn = call.field("function");
  if (!fn) return null;
  if (fn.kind() === "identifier") {
    const resolved = resolveName(fn, local);
    const binding = resolved?.kind === "import" ? resolved.binding : null;
    return { module: binding?.module ?? null, name: binding?.name ?? null, member: null, base: fn, resolved };
  }
  if (fn.kind() === "member_expression") {
    const object = fn.field("object");
    const property = fn.field("property")?.text() ?? null;
    if (!object || object.kind() !== "identifier") return null;
    const resolved = resolveName(object, local);
    const binding = resolved?.kind === "import" ? resolved.binding : null;
    if (binding?.name === "*") return { module: binding.module, name: property, member: null, base: object, resolved };
    return { module: binding?.module ?? null, name: binding?.name ?? null, member: property, base: object, resolved };
  }
  return null;
}

/** `codemod/x` and `codemod:x` name one module. */
export const sameModule = (module: string | null, want: string): boolean =>
  module !== null && (module === want || module.replace(/^codemod:/, "codemod/") === want);

/**
 * The package dir a callee is declared in, when `symbols()` resolved it into
 * a file of the target: an import of `@codemod-models/*` resolves through the
 * workspace into the package's source.
 */
export function declaredInPackage(callee: Callee | null, targetRoot: string, packages: Packages): string | null {
  if (callee?.resolved?.kind !== "declaration" || !callee.resolved.file.startsWith(targetRoot)) return null;
  const rel = callee.resolved.file.slice(targetRoot.length).replace(/^\//, "");
  return packageOf(rel, packages)?.dir ?? null;
}
