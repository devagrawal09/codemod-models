import { parse } from "codemod/ast-grep";
import { commitChanges, type WorkflowFile } from "codemod/workflow";
import type { SgRoot } from "codemod/ast-grep";
import { createPlan, planEdits, summarize } from "../src/index.ts";
function transform(root: SgRoot) {
  const path = root.relativeFilename();
  const summary = summarize(root, path);
  /**
   * Standalone class fixtures emulate the explicit activation produced by the
   * project inventory. Cross-file activation is tested by the actual workflow.
   */
  const plan = summary.stylesheet
    ? createPlan([summary])
    : { active: true, stylesheet: null, issues: [], theme: [] };
  const edits = planEdits(root, path, plan);
  return edits.length ? root.root().commitEdits(edits) : null;
}

export default function apply(file: WorkflowFile) {
  const root = parse(file);
  const text = transform(root);
  if (text !== null) commitChanges([root.root().replace(text)]);
}
