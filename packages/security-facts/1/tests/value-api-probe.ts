import { parse } from "codemod/ast-grep";
import { lookup, type FlowMeta } from "codemod/semantic";
import { forEachFile, step } from "codemod/workflow";
import { securityFacts, type LibrarySecurity } from "../src/index.ts";

const demo: LibrarySecurity = {
  library: { name: "demo-db", ecosystem: "npm", modules: ["demo-db"], modeledFor: "test" },
};

export default async function probe() {
  return await step("Resolve repeated caller arguments",
    forEachFile({ include: ["src/*.js"] }, async (file) => {
      const root = parse(file, { language: "javascript" }).root();
      const [recursive, passed, fromFlow] = root.findAll("inspect($VALUE)").map((call) => call.getMatch("VALUE")!);
      const origin = root.find("new Client()")!;
      const { context, valueApi } = securityFacts();
      const ctx = context([demo], "javascript");
      ctx.lookups.flow.sources = lookup<FlowMeta>([[fromFlow!, origin, { kind: "call", via: "assign", name: null, index: null, boundary: false }]]);
      ctx.lookups.flow.returns = lookup<FlowMeta>([]);
      const callers = ctx.lookups.callers;
      let queries = 0;
      ctx.lookups.callers = new Proxy(callers, {
        get: (target, prop) => prop === "get" ? (node: Parameters<typeof callers.get>[0]) => {
          queries++;
          return target.get(node);
        } : Reflect.get(target, prop),
      });
      const missing = await valueApi(recursive, ctx, 0, false);
      const recursiveQueries = queries;
      const missingAgain = await valueApi(recursive, ctx, 0, false);
      const repeatedMissQueries = queries - recursiveQueries;

      const tooDeep = await valueApi(passed, ctx, 9, false);
      const withinLimit = await valueApi(passed, ctx, 8, false);
      const beforeHit = queries;
      const cached = await valueApi(passed, ctx, 8, false);
      const repeatedHitQueries = queries - beforeHit;
      const otherContext = await valueApi(passed, context([], "javascript"), 8, false);

      const noCrawl = await valueApi(fromFlow, ctx, 0, false);
      const canCrawl = await valueApi(fromFlow, ctx, 0, true);

      return {
        missing, missingAgain, recursiveQueries, repeatedMissQueries, tooDeep,
        withinLimit: withinLimit?.api, interprocedural: withinLimit?.interprocedural,
        cached: cached?.api, repeatedHitQueries, otherContext, noCrawl, canCrawl: canCrawl?.api,
      };
    }),
  );
}
