import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { securityFacts, type LibrarySecurity } from "../src/index.ts";

/** A made-up library, so the resolver is tested without any library model. */
const DEMO: LibrarySecurity = {
  library: { name: "demo-db", ecosystem: "npm", modules: ["demo-db"], modeledFor: "test" },
  types: { "Client()": ["Client"] },
  sinks: [{ api: "Client().run", kind: "sql", args: [0] }],
  inert: ["Client", "connect"],
};

/** One line per call that reaches the made-up library: `<file>:<line> <api> via <how>`. */
export default async function probe() {
  const scanned = await step(
    "Resolve the fixture's calls",
    forEachFile({ include: ["src/**/*.ts", "src/**/*.js"] }, async (file) => {
      const language = file.path.endsWith(".js") ? "javascript" : "typescript";
      const facts = securityFacts();
      const ctx = facts.context([DEMO], language);
      const hits = await facts.apiCalls(parse(file, { language }).root(), ctx);
      return hits.map((hit) => `${file.path}:${hit.node.range().start.line + 1} ${hit.api} via ${hit.via}`);
    }),
  );
  return { lines: scanned.outputs.flat().sort(), failures: scanned.failures };
}
