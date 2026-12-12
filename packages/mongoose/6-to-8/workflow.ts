import { parse } from "codemod/ast-grep";
import {
  step,
  forEachFile,
  commitChanges,
  type WorkflowContext,
} from "codemod/workflow";
import { planMigration } from "./src/index.ts";

export default async function main({ params }: WorkflowContext) {
  const assumeNoGlobalStrictQueryOverride =
    params.assumeNoGlobalStrictQueryOverride === true;
  for (const language of ["javascript", "typescript", "tsx"] as const) {
    const includes = {
      javascript: ["**/*.js", "**/*.mjs", "**/*.cjs", "**/*.jsx"],
      typescript: ["**/*.ts", "**/*.mts", "**/*.cts"],
      tsx: ["**/*.tsx"],
    };

    await step(
      "Mongoose 6 to 8 (" + language + ")",
      forEachFile(
        {
          language,
          include: includes[language],
          exclude: [
            "**/node_modules/**",
            "**/dist/**",
            "**/build/**",
            "**/*.d.ts",
          ],
        },
        (file) => {
          const plan = planMigration(parse(file), {
            semanticLanguage: language,
            assumeNoGlobalStrictQueryOverride,
          });
          if (plan.edits.length) commitChanges(plan.edits);
          return plan.issues.length
            ? { file: file.path, issues: plan.issues }
            : undefined;
        },
      ),
    );
  }
}
