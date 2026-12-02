// Runs a few lines of a codemod, written in the test, through the real engine:
// `body` becomes a callback with `root`, the React 18 model's read helpers, the
// React 19 model's `pruneImports` and every migrate helper in scope. The target
// is the files given plus a package.json on React 18.

import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { runCallback, type CallbackRun } from "codemod/testing";

const dir = fileURLToPath(new URL("./.callbacks/", import.meta.url));
const migration = fileURLToPath(new URL("../src/index.ts", import.meta.url));

export const REACT_18 = JSON.stringify({ dependencies: { react: "^18.3.1" } });

const MIGRATE = [
  "migrateForwardRef",
  "migrateContextProvider",
  "migrateUseContext",
  "migrateUseFormState",
  "migrateRender",
  "migrateDefaultProps",
  "migrateTestUtilsAct",
];

export async function run(body: string, files: Record<string, string>): Promise<CallbackRun> {
  const source = `
import { parse } from "codemod/ast-grep";
import { commitChanges } from "codemod/workflow";
import { react as react18 } from "@codemod-models/react-18";
import { react as react19 } from "@codemod-models/react-19";
import { ${MIGRATE.join(", ")} } from ${JSON.stringify(migration)};

export default (file) => {
  const root = parse(file).root();
  const { findComponents, findContextUses, removePropTypes } = react18();
  const { pruneImports } = react19({ checkVersion: false });
  ${body}
};
`;
  mkdirSync(dir, { recursive: true });
  const path = `${dir}${createHash("sha1").update(source).digest("hex").slice(0, 12)}.ts`;
  writeFileSync(path, source);
  const language = Object.keys(files).some((f) => f.endsWith(".tsx")) ? "tsx" : "typescript";
  return runCallback(path, { target: { "package.json": REACT_18, ...files }, language });
}

/** The files the run changed, with their new text; fails with the callback's errors. */
export function changes(run: CallbackRun): Record<string, string | null> {
  if (run.failures.length) throw new Error(run.failures.map((f) => `${f.path}: ${f.error}`).join("\n"));
  return { ...run.changes };
}

/** Why the callback failed. */
export function failure(run: CallbackRun): string {
  const found = run.failures[0];
  if (!found) throw new Error(`expected a failure, got changes ${JSON.stringify(run.changes)}`);
  return found.error;
}
