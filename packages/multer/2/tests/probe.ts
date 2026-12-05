import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { securityFacts } from "@codemod-models/security-facts-1";
import { taint } from "@codemod-models/taint-1";
import model from "../src/index.ts";

/**
 * Reads the fixture with this model's facts and returns one line per call that reaches the library,
 * `<file>:<line> <api> => <what the model says it is>`, and one line per configuration of the
 * middleware, `<file>:<line> <api> config => <field>=<who decides it> ...`.
 */
export default async function probe() {
  const scanned = await step(
    "Read the fixture with the model's facts",
    forEachFile({ include: ["src/**/*.ts"], language: "typescript" }, async (file) => {
      const facts = securityFacts();
      const libraries = model().security();
      const ctx = facts.context(libraries, "typescript");
      const root = parse(file).root();
      const hits = await facts.apiCalls(root, ctx);
      const lines: string[] = [];
      for (const hit of hits) {
        const library = hit.library;
        const says: string[] = [];
        for (const fact of library.requestFields ?? []) if (facts.apiMatches(fact.api, hit.api)) says.push("request-fields");
        if ((library.inert ?? []).some((api) => facts.apiMatches(api, hit.api))) says.push("inert");
        lines.push(`${file.path}:${hit.node.range().start.line + 1} ${hit.api} => ${[...new Set(says)].sort().join(" ") || "unlisted"}`);
      }
      for (const config of await taint().requestFields(root, ctx)) {
        const owners = Object.entries(config.owners).filter(([field]) => field.startsWith("file.")).map(([field, owner]) => `${field.slice(5)}=${owner}`).sort();
        lines.push(`${file.path}:${config.line} ${config.api} config => ${owners.join(" ")}${config.note ? " (opaque)" : ""}`);
      }
      return lines;
    }),
  );
  return { lines: scanned.outputs.flat().sort(), failures: scanned.failures };
}
