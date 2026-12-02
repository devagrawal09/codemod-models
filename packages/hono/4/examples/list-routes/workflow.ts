import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { hono } from "@codemod-models/hono-4";

// codemod run ./examples/list-routes --target <project>
// Logs every route and middleware each served app answers, with full paths through route() mounts in other files.
export default async function main() {
  await step(
    "List routes",
    forEachFile({ include: ["**/*.{ts,tsx}"], exclude: ["**/node_modules/**"], containing: "hono" }, (file) => {
      const root = parse(file, { language: file.path.endsWith(".tsx") ? "tsx" : "typescript" }).root();
      if (!root.find({ rule: { kind: "import_statement", has: { field: "source", regex: "^['\"]hono(/|['\"])" } } })) return;
      const { findAdapters, routeTable } = hono();
      const served = new Map(findAdapters(root).filter((a) => a.appNode).map((a) => [a.appNode!.key(), a]));
      for (const adapter of served.values()) {
        console.log(`${file.path}: served by ${adapter.kind}${adapter.platform ? ` (${adapter.platform})` : ""}`);
        for (const entry of routeTable(adapter.appNode!)) {
          console.log(`  ${entry.kind === "middleware" ? "use" : entry.methods.join(",")} ${entry.paths?.join(", ") ?? "(path not static)"}`);
        }
      }
    }),
  );
}
