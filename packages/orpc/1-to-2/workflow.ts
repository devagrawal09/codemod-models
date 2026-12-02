// codemod run .
// Moves an oRPC 1 app to oRPC 2. oRPC 2 maps error codes to statuses on the
// handler, where oRPC 1 set them where errors were thrown, so the statuses are
// read from every file before any file is migrated.
import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { DEFAULT_RANGE, mergeErrorStatuses, migrateDependencies, migrateFile, readErrorStatuses, type ErrorStatus } from "./src/index.ts";

const SOURCES = "**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}";
/** Files that import oRPC: where errors are thrown and defined. */
const ORPC_IMPORTS = { include: SOURCES, exclude: "**/*.d.ts", containing: "@orpc/" };
/** Files the oRPC 1 model reads: those, and files that call a client imported from another file. */
const ORPC_FILES = { include: SOURCES, exclude: "**/*.d.ts", containing: "orpc" };

export default async function main({ params }: { params: Record<string, string | undefined> }) {
  const read = await step(
    "Read oRPC 1 error statuses",
    forEachFile(ORPC_IMPORTS, (file) => {
      const { found, manual } = readErrorStatuses(parse(file).root());
      return found.length || manual.length ? { found, manual } : undefined;
    }),
  );
  const { statuses, manual: conflicts } = await step("Give each code one status", () =>
    mergeErrorStatuses(read.outputs.flatMap((r) => r.found as ErrorStatus[])),
  );

  const code = await step(
    "Move the code to oRPC 2",
    forEachFile(ORPC_FILES, (file) => {
      const migration = migrateFile(parse(file).root(), { errorStatuses: statuses });
      if (migration.changes.length) commitChanges(migration.changes);
      if (!migration.changes.length && !migration.manual.length) return undefined;
      return { file: file.path, changed: migration.changes.length > 0, packages: migration.packages, manual: migration.manual };
    }),
  );

  const deps = await step("Move the @orpc packages to oRPC 2", () =>
    migrateDependencies(params.version ?? DEFAULT_RANGE, code.outputs.filter((o) => o.packages.length).map(({ file, packages }) => ({ file, packages }))),
  );

  return {
    changed: code.outputs.filter((o) => o.changed).map((o) => o.file),
    leftForYou: [...read.outputs.flatMap((r) => r.manual), ...conflicts, ...code.outputs.flatMap((o) => o.manual), ...deps],
  };
}
