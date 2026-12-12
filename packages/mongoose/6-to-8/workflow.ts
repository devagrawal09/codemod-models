import { parse } from "codemod/ast-grep";
import { dependencies, semver } from "codemod/deps";
import {
  step,
  forEachFile,
  commitChanges,
  type WorkflowContext,
} from "codemod/workflow";
import { planMigration } from "./src/index.ts";

function isMongoose6File(path: string): boolean {
  const pkg = dependencies()
    .packages({ all: true })
    .filter((p) =>
      (p.dir === "." || path.startsWith(p.dir + "/")) && p.declaration("mongoose"),
    )
    .sort((a, b) => b.dir.length - a.dir.length)[0];
  const declaration = pkg?.declaration("mongoose");
  if (!declaration) return true; // Preserve support for isolated source trees.
  let installed: string | null = null;
  try {
    const version = declaration.installed()?.version;
    if (version && declaration.accepts(version) === true) installed = version;
  } catch {
    // There may be no readable lockfile.
  }
  return semver.major(installed ?? declaration.minVersion() ?? "") === 6;
}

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
          if (!isMongoose6File(file.path)) return;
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
