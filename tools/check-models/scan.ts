/**
 * The per-file checks: which rules apply to a file follows from its role
 * (a workflow package's `workflow.ts` or helper, model source, the docker
 * model). Fixes are written here when asked for (`root.commitEdits`, then
 * `file.write`: the trailing-comment deletions are text ranges, which
 * `commitChanges` does not take), and their findings come back marked `fixed`.
 */
import { parse } from "codemod/ast-grep";
import type { Edit } from "codemod/ast-grep";
import type { WorkflowFile } from "codemod/workflow";
import { type Finding, importsByLocal, roleOf, setLanguage } from "./rules/common.ts";
import { isEmitted, type Packages } from "./rules/packages.ts";
import { modelKnowsOnlyItself } from "./rules/knows-itself.ts";
import { moduleLayout, moduleRefs, workflowImports } from "./rules/imports.ts";
import { comments } from "./rules/comments.ts";
import { piecesNeverCommit } from "./rules/commit.ts";
import { dockerKnowsNoFramework } from "./rules/docker.ts";
import { packageManagerAndFormatter } from "./rules/pm.ts";
import { piecesInsideSteps } from "./rules/steps.ts";

/** What the workflow passes to every file. */
export interface ScanContext {
  /** Every package, classified (`rules/packages.ts`). */
  packages: Packages;
  fixImports: boolean;
  fixComments: boolean;
}

/** A finding, marked when a fix in this run took care of it. */
export type ScanFinding = Finding & { fixed?: boolean };

/** One file's findings, the `@codemod-models/*` packages it imports, and what a fix could not do. */
export interface ScanResult {
  path: string;
  findings: ScanFinding[];
  modelImports: { specifier: string; line: number }[];
  fixError: string | null;
  /** What is worth knowing but is not a violation. */
  notes: string[];
}

/** Run the rules that apply to one file. */
export async function scanFile(file: WorkflowFile, ctx: ScanContext): Promise<ScanResult | undefined> {
  const role = roleOf(file.path, ctx.packages);
  if (!role.pkg) return undefined;
  const checked = role.migrationWorkflow || role.modelSource || role.migrationHelper || (role.example && role.workflowFile);
  if (!checked) return undefined;
  const language = file.path.endsWith(".tsx") ? "tsx" : "typescript";
  setLanguage(language);
  const emitted = isEmitted(file.path, ctx.packages);
  const root = parse(file, { language }).root();
  const local = importsByLocal(root);
  const parseErrors = root.findAll({ rule: { kind: "ERROR" } });
  const parseNote = parseErrors.length
    ? [`parse errors in ${file.path} (tree-sitter ${language}, ${parseErrors.length} ERROR node(s) from line ${parseErrors[0]!.range().start.line + 1}): checks on this file may miss or misplace things`]
    : [];
  const findings: ScanFinding[] = [];
  const edits: Edit[] = [];
  const notes: string[] = [...parseNote];

  if (role.migrationWorkflow) {
    findings.push(...workflowImports(file.path, root));
    const absolute = root.getRoot().filename() ?? "";
    const targetRoot = absolute.endsWith(file.path) ? absolute.slice(0, absolute.length - file.path.length) : "";
    const steps = piecesInsideSteps(file.path, root, local, targetRoot, ctx.packages);
    findings.push(...steps.findings);
    notes.push(...steps.preview);
  }
  if ((role.workflowFile || role.modelSource) && !emitted) {
    const result = comments(file.path, root, ctx.fixComments);
    findings.push(...result.findings);
    edits.push(...result.edits);
  }
  if (role.modelSource) findings.push(...piecesNeverCommit(file.path, root, local));
  if (role.migrationHelper) {
    for (const f of piecesNeverCommit(file.path, root, local)) notes.push(`pieces-never-commit (preview, migration helper): ${f.file}:${f.line} ${f.message}`);
  }
  if (role.modelSource && role.info) findings.push(...modelKnowsOnlyItself(file.path, root, role.info, ctx.packages));
  if (role.dockerModel && role.modelSource) findings.push(...dockerKnowsNoFramework(file.path, root));
  if (!role.example) findings.push(...(await packageManagerAndFormatter(file.path, root, local)));
  const layout = moduleLayout(file.path, root, local, ctx.fixImports);
  findings.push(...layout.findings);

  let fixError: string | null = null;
  const all = [...layout.edits, ...edits];
  if (all.length) {
    try {
      file.write(root.commitEdits(all, { overlaps: "first-wins" }));
      for (const f of findings) {
        if (f.rule === "no-non-tsdoc-comments" && ctx.fixComments) f.fixed = true;
        if (f.rule === "new-module-layout" && ctx.fixImports && f.fixable) f.fixed = true;
      }
    } catch (error) {
      fixError = String(error);
    }
  }
  const modelImports = role.example
    ? []
    : moduleRefs(root)
        .filter((ref) => ref.specifier.startsWith("@codemod-models/"))
        .map((ref) => ({ specifier: ref.specifier, line: ref.node.range().start.line + 1 }));
  return { path: file.path, findings, modelImports, fixError, notes };
}
