import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { securityFacts } from "@codemod-models/security-facts-1";
import model from "../src/index.ts";

/**
 * Reads the fixture with this model's facts and returns one line per call that reaches the
 * library: `<file>:<line> <api> => <what the model says it is>`. A call with no fact is `unlisted`.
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
      const sinks = facts.sinkHits(hits, ctx, root);
      const lines: string[] = [];
      for (const hit of hits) {
        const library = hit.library;
        const says: string[] = [];
        for (const sink of sinks) if (sink.call.equals(hit.node)) says.push(`sink:${sink.kind}${sink.variant ? `/${sink.variant}` : ""}[${sink.args.length}]`);
        for (const fact of library.sanitizers ?? []) if (facts.apiMatches(fact.api, hit.api)) says.push(`sanitizer:${fact.for.join("+")}`);
        for (const fact of library.checks ?? []) if (facts.apiMatches(fact.api, hit.api)) says.push(`check:${fact.for.join("+")}`);
        for (const fact of library.propagators ?? []) if (fact.api !== undefined && facts.apiMatches(fact.api, hit.api)) says.push("propagator");
        for (const fact of library.actions ?? []) if (facts.apiMatches(fact.api, hit.api)) says.push(`action:${fact.kind}`);
        for (const fact of library.guards ?? []) if (facts.apiMatches(fact.api, hit.api)) says.push(`guard:${fact.as}/${fact.proves}`);
        for (const fact of library.crypto ?? []) if (facts.apiMatches(fact.api, hit.api)) says.push(`crypto:${fact.operation}${fact.scope === "symmetric" ? "/symmetric" : ""}`);
        for (const fact of library.switches ?? []) if (facts.apiMatches(fact.api, hit.api)) says.push(`switch:${fact.concern}`);
        if ((library.inert ?? []).some((api) => facts.apiMatches(api, hit.api))) says.push("inert");
        lines.push(`${file.path}:${hit.node.range().start.line + 1} ${hit.api} => ${[...new Set(says)].sort().join(" ") || "unlisted"}`);
      }
      return lines;
    }),
  );
  return { lines: scanned.outputs.flat().sort(), failures: scanned.failures };
}
