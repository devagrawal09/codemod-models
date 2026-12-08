/**
 * Rules on what a file imports.
 *
 * workflow-imports: a migration's `workflow.ts` imports only `codemod/*` and
 * `@codemod-models/*`.
 *
 * new-module-layout: the 2.1 layout. `codemod/main` and `codemod/langs/*`
 * are gone, lookups come from `codemod/semantic`, whole-file changes from
 * `codemod/files`, `commitChanges` from `codemod/workflow`, and
 * `files.create` becomes `commitChanges([createFile(…)])`. With
 * `--param fix=imports` the import moves are rewritten, as
 * `codemod workflow upgrade` does; staging calls are reported only.
 */
import type { Edit, SgNode } from "codemod/ast-grep";
import { remove, replace } from "codemod/ast-edit";
import { bindingOf, calleeOf, type Finding, type ImportBinding, lineOf, sameModule, stringValue } from "./common.ts";

/** Lookups that moved from `codemod/ast-grep` to `codemod/semantic`, with the types that went along. */
export const SEMANTIC_NAMES = new Set([
  "symbols", "dataflow", "callGraph", "types", "entryPoints", "crawl", "join", "lookup",
  "AnalysisLanguage", "Edge", "NodeKey", "Lookup", "LookupJSON", "ReachedJSON", "FlowMeta", "ModuleMeta",
  "SiteMeta", "SymbolsOptions", "EntryPoint", "EntryPoints", "EntryPointRule", "Reached", "ReachedMap",
  "CrawlOptions", "DefinitionKind", "SpecifierOptions",
]);

/** Whole-file changes that moved from `codemod/ast-edit` to `codemod/files`. */
export const FILE_CHANGE_NAMES = new Set(["createFile", "moveFile", "deleteFile"]);

/** One module specifier the file names, and where. */
export interface ModuleRef {
  specifier: string;
  node: SgNode;
  kind: "import" | "export" | "dynamic" | "require";
}

/** Every module the file names: static imports, re-exports, `import()` and `require()`. */
export function moduleRefs(root: SgNode): ModuleRef[] {
  const out: ModuleRef[] = [];
  for (const statement of root.findAll({ rule: { any: [{ kind: "import_statement" }, { kind: "export_statement" }] } })) {
    const specifier = stringValue(statement.field("source"));
    if (specifier !== null) out.push({ specifier, node: statement, kind: statement.kind() === "import_statement" ? "import" : "export" });
  }
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const fn = call.field("function");
    const arg = call.field("arguments")?.child(1);
    const specifier = stringValue(arg);
    if (specifier === null) continue;
    if (fn?.kind() === "import") out.push({ specifier, node: call, kind: "dynamic" });
    else if (fn?.kind() === "identifier" && fn.text() === "require") out.push({ specifier, node: call, kind: "require" });
  }
  return out;
}

/** workflow-imports: flag anything but `codemod/*` and `@codemod-models/*`. */
export function workflowImports(path: string, root: SgNode): Finding[] {
  return moduleRefs(root)
    .filter((ref) => !/^codemod([/:]|$)/.test(ref.specifier) && !ref.specifier.startsWith("@codemod-models/"))
    .map((ref) => ({
      file: path,
      line: lineOf(ref.node),
      rule: "workflow-imports" as const,
      message: ref.specifier.startsWith(".")
        ? `relative import "${ref.specifier}": move it into a model package and import it as @codemod-models/*`
        : `imports "${ref.specifier}": a workflow imports only codemod/* and @codemod-models/*`,
    }));
}

/** Where a moved import binding should come from in 2.1, or null when it stays. */
function movedTo(binding: ImportBinding): string | null {
  const { module, name } = binding;
  if (sameModule(module, "codemod/ast-grep") && SEMANTIC_NAMES.has(name)) return "codemod/semantic";
  if (sameModule(module, "codemod/ast-edit") && FILE_CHANGE_NAMES.has(name)) return "codemod/files";
  if (name === "commitChanges" && /^codemod[/:]/.test(module) && !sameModule(module, "codemod/workflow")) return "codemod/workflow";
  return null;
}

/** The result of the layout rule on one file: findings, and the edits `fix=imports` makes. */
export interface LayoutResult {
  findings: Finding[];
  edits: Edit[];
}

/** new-module-layout on one file; `fix` builds the import rewrites. */
export function moduleLayout(path: string, root: SgNode, local: Map<string, ImportBinding>, fix: boolean): LayoutResult {
  const findings: Finding[] = [];
  const edits: Edit[] = [];
  const flag = (node: SgNode, message: string, fixable = false) =>
    findings.push({ file: path, line: lineOf(node), rule: "new-module-layout", message, ...(fixable ? { fixable } : {}) });
  /** Specifiers to add to a module, from the statements they leave. */
  const moves = new Map<string, string[]>();

  for (const ref of moduleRefs(root)) {
    const spec = ref.specifier.replace(/^codemod:/, "codemod/");
    const source = ref.node.field("source") ?? ref.node.field("arguments")?.child(1);
    if (spec === "codemod/main") {
      flag(ref.node, `"${ref.specifier}" is gone in 2.1: import from codemod/ast-grep`, Boolean(source));
      if (fix && source) edits.push(replace(source, JSON.stringify("codemod/ast-grep")));
    } else if (/^codemod\/langs\//.test(spec)) {
      const target = spec.replace(/^codemod\/langs\//, "codemod/ast-grep/langs/");
      flag(ref.node, `"${ref.specifier}" is gone in 2.1: import from ${target}`, Boolean(source));
      if (fix && source) edits.push(replace(source, JSON.stringify(target)));
    }
  }

  for (const statement of root.findAll({ rule: { kind: "import_statement" } })) {
    const specs = statement.findAll({ rule: { kind: "import_specifier" } });
    const bindings = specs.map((spec) => bindingOf(spec)).filter((b): b is ImportBinding => b !== null);
    const leaving = bindings.filter((b) => movedTo(b) !== null);
    for (const binding of bindings) {
      if (binding.name === "createFile" && sameModule(binding.module, "codemod/workflow")) {
        flag(binding.specifier, "the staging createFile from codemod/workflow: use commitChanges([createFile(…)]) with createFile from codemod/files");
      }
    }
    const rewritable = !/^import\s+type\b/.test(statement.text()) && !statement.find({ rule: { kind: "namespace_import" } });
    for (const binding of leaving) {
      const to = movedTo(binding)!;
      flag(binding.specifier, `${binding.name} from "${binding.module}": import it from ${to}`, rewritable);
    }
    if (!fix || leaving.length === 0 || !rewritable) continue;
    for (const binding of leaving) {
      const to = movedTo(binding)!;
      moves.set(to, [...(moves.get(to) ?? []), binding.specifier.text()]);
    }
    const kept = bindings.filter((b) => !leaving.includes(b)).map((b) => b.specifier.text());
    const clause = statement.find({ rule: { kind: "import_clause" } });
    const defaultName = clause?.children().find((c) => c.kind() === "identifier")?.text();
    const head = [defaultName, kept.length ? `{ ${kept.join(", ")} }` : null].filter(Boolean).join(", ");
    edits.push(head ? replace(statement, `import ${head} from ${statement.field("source")!.text()};`) : remove(statement));
  }

  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const callee = calleeOf(call, local);
    if (callee && sameModule(callee.module, "codemod/files") && callee.name === "files" && callee.member === "create") {
      flag(call, "files.create is deprecated in 2.1: commitChanges([createFile(path, text)]) (createFile from codemod/files)");
    }
  }

  if (fix && moves.size) edits.push(...addSpecifiers(root, moves));
  return { findings, edits };
}

/** Add moved specifiers: into an existing value import of the module, else as a new statement after the last import. */
function addSpecifiers(root: SgNode, moves: Map<string, string[]>): Edit[] {
  const edits: Edit[] = [];
  const statements = root.findAll({ rule: { kind: "import_statement" } });
  const newLines: string[] = [];
  for (const [module, names] of moves) {
    const existing = statements.find(
      (s) =>
        sameModule(stringValue(s.field("source")), module) &&
        !/^import\s+type\b/.test(s.text()) &&
        s.find({ rule: { kind: "named_imports" } }),
    );
    if (existing) {
      const named = existing.find({ rule: { kind: "named_imports" } })!;
      const present = named.findAll({ rule: { kind: "import_specifier" } }).map((s) => s.text());
      const all = [...present, ...names.filter((n) => !present.includes(n))];
      edits.push(replace(named, `{ ${all.join(", ")} }`));
    } else {
      newLines.push(`import { ${names.join(", ")} } from "${module}";`);
    }
  }
  if (newLines.length) {
    const last = statements.at(-1)!;
    edits.push({ startPos: last.range().end.index, endPos: last.range().end.index, insertedText: `\n${newLines.join("\n")}` });
  }
  return edits;
}
