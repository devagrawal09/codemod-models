import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { drizzle } from "@codemod-models/drizzle-1";

// codemod run ./examples/check-relations
// Drizzle gives `r.many.posts()` its columns from the relation back on posts. With none
// (or two that could pair), the client throws when it builds the relations; this finds them first.
export default async function main() {
  const found = await step(
    "Find relations Drizzle can't pair",
    forEachFile({ include: ["**/*.{ts,tsx}"], exclude: ["**/node_modules/**"] }, (file) => {
      if (!file.text.includes("defineRelations")) return;
      const { findRelations, oppositeOf } = drizzle();
      const problems: string[] = [];
      for (const relation of findRelations(parse(file).root())) {
        if (relation.from.length) continue;
        const at = `${file.path}:${relation.node.range().start.line + 1}`;
        try {
          if (!oppositeOf(relation)) problems.push(`${at}: ${relation.source}.${relation.name} has no from and to, and ${relation.target} has no relation back`);
        } catch (error) {
          problems.push(String(error instanceof Error ? error.message : error));
        }
      }
      return problems;
    }),
  );
  return { problems: found.outputs.flat() };
}
