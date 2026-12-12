import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { configurationOf } from "@codemod-models/moment-2";
import { findCalls } from "@codemod-models/date-fns-3";
import { migrateFile, type Issue } from "./src/index.ts";

const FILES = {
  include: ["**/*.{js,jsx,mjs,cjs,ts,mts,cts,tsx}"],
  exclude: ["**/node_modules/**", "**/dist/**", "**/build/**", "**/vendor/**", "**/*.d.{ts,mts,cts}"],
};
const options = (path: string) => ({ language: /\.(ts|mts|cts)$/.test(path) ? "typescript" as const : "tsx" as const });

interface Location {
  file: string;
  line: number;
}
interface FileResult {
  file: string;
  migrated: number;
  flagged: Issue[];
}

export default async function main() {
  const scan = await step("Look for shared date configuration", forEachFile(FILES, (file) => {
    const text = file.text ?? "";
    if (!/moment|date-fns/.test(text)) return undefined;
    const root = parse(file, options(file.path)).root();
    const nodes = [
      ...(/moment/.test(text) ? configurationOf(root) : []),
      ...(/date-fns/.test(text) ? findCalls(root).filter((c) => c.api === "setDefaultOptions").map((c) => c.node) : []),
    ];
    return nodes.length ? nodes.map((n) => ({ file: file.path, line: n.range().start.line + 1 })) : undefined;
  }));
  const configuration = scan.outputs.flatMap((list) => (list ?? []) as Location[])
    .sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
  const migration = await step("Move direct Moment formats", forEachFile(FILES, (file) => {
    if (!/moment/.test(file.text ?? "")) return undefined;
    const root = parse(file, options(file.path)).root();
    const { changes, migrated, flagged } = migrateFile(root, { configured: !!configuration.length });
    if (changes.length) commitChanges(changes);
    return migrated || flagged.length ? { file: file.path, migrated, flagged } : undefined;
  }));
  const files = migration.outputs.filter((o): o is FileResult => !!o).sort((a, b) => a.file.localeCompare(b.file));
  return { files, configuration, leftForYou: files.filter((f) => f.flagged.length).map((f) => f.file) };
}
