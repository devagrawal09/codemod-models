import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import {
  createPlan,
  planEdits,
  summarize,
  type FileSummary,
} from "./src/index.ts";

const scope = {
  include: ["**/*.{css,html,jsx,tsx,js,cjs,mjs,ts,cts,mts}"],
  exclude: [
    "**/{node_modules,dist,build,coverage,.next,.git}/**",
    "**/*.min.css",
  ],
};
export default async function main() {
  const analysis = await step(
    "Inventory Tailwind stylesheet and config owners",
    forEachFile(scope, (file) => {
      const f = summarize(parse(file), file.path);
      return f.legacy || f.config || f.plugin || f.stylesheet || f.classCount
        ? f
        : undefined;
    }),
  );
  if (analysis.failures.length)
    throw new Error(
      "Tailwind inventory was incomplete: " + JSON.stringify(analysis.failures),
    );
  /** Copy frozen objects into a JSON value for the per-file callbacks. */
  const summaries = JSON.parse(
    JSON.stringify(analysis.outputs),
  ) as FileSummary[];
  const plan = createPlan(summaries);
  const inventory = summaries.reduce(
    (acc, f) => ({
      tokens: acc.tokens + f.tokenCount,
      classes: acc.classes + f.classCount,
      plugins: acc.plugins + f.pluginCount,
      directives: acc.directives + f.directiveCount,
    }),
    { tokens: 0, classes: 0, plugins: 0, directives: 0 },
  );
  const changes = await step(
    "Apply target-model edits",
    forEachFile(scope, (file) => {
      if (!plan.active && !plan.issues.some((x) => x.path === file.path))
        return;
      const edits = planEdits(parse(file), file.path, plan);
      if (edits.length) commitChanges(edits);
    }),
  );
  if (changes.failures.length)
    throw new Error(
      "Some Tailwind edits could not be committed: " +
        JSON.stringify(changes.failures),
    );
  return {
    inventory,
    active: plan.active,
    stylesheet: plan.stylesheet,
    plannedTheme: plan.theme.length,
    issues: plan.issues,
    changes: changes.changes,
  };
}
