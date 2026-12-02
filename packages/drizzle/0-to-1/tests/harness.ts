import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { runWorkflow, type FileTree, type WorkflowRun } from "codemod/testing";

const WORKFLOW = fileURLToPath(new URL("../workflow.ts", import.meta.url));

/** A package.json on Drizzle ORM 0.45, with drizzle-kit and `extra` dependencies. */
export function drizzle0Package(extra: Record<string, string> = {}): string {
  return `${JSON.stringify({ name: "app", dependencies: { "drizzle-orm": "^0.45.2", postgres: "^3.4.7", ...extra }, devDependencies: { "drizzle-kit": "^0.31.4" } }, null, 2)}\n`;
}

/** A schema of users and their posts, which most specs share. */
export const SCHEMA = `import { pgTable, integer, text, timestamp } from "drizzle-orm/pg-core";
export const users = pgTable("users", { id: integer("id").primaryKey(), name: text("name"), deletedAt: timestamp("deleted_at") });
export const posts = pgTable("posts", { id: integer("id").primaryKey(), authorId: integer("author_id").notNull(), title: text("title") });
`;

/** Run the migration's workflow on a Drizzle 0.x project with `files` (plus `src/schema.ts` unless given). */
export async function migrate(files: FileTree): Promise<WorkflowRun> {
  const target = { "package.json": drizzle0Package(), "src/schema.ts": SCHEMA, ...files };
  const run = await runWorkflow(WORKFLOW, { host: "quickjs", target });
  if (!run.ok) throw new Error(`workflow failed: ${run.error}`);
  return run;
}

/** Run the workflow on `before` and compare each file of `after` with what it left. */
export async function migrates(before: FileTree, after: Record<string, string>): Promise<void> {
  const run = await migrate(before);
  for (const [path, text] of Object.entries(after)) assert.equal(run.files[path], text, path);
}

/** What the workflow left for the user to do: the errors of files it couldn't rewrite. */
export async function leftOver(before: FileTree): Promise<string[]> {
  return ((await migrate(before)).output as { leftForYou: string[] }).leftForYou;
}
