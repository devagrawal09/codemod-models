// codemod run .
import { step } from "codemod/workflow";
import type { WorkflowContext } from "codemod/workflow";
import { migrate } from "./src/migrate.ts";
import type { Options } from "./src/migrate.ts";
import { summarize } from "./src/summary.ts";

/**
 * Sync node:fs calls become `await fs.promises.*`, and the functions around
 * them async, as far up the callers as that is provably safe. One step per
 * language (each has its own call graph); the run's output is the report.
 */
export default async function main(ctx: WorkflowContext<Options>) {
  const options: Options = { exclude: ctx.params.exclude ?? [] };
  const typescript = await step("fs-to-async: typescript", () => migrate("typescript", options));
  const tsx = await step("fs-to-async: tsx", () => migrate("tsx", options));
  const javascript = await step("fs-to-async: javascript", () => migrate("javascript", options));
  const jsx = await step("fs-to-async: jsx", () => migrate("jsx", options));
  return summarize([typescript, tsx, javascript, jsx]);
}
