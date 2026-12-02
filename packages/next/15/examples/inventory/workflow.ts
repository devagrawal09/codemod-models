// What a Next.js 15 app is made of, per app router and pages router file, and
// (with `--param fix=true`) every request API awaited where it can be.
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { next } from "@codemod-models/next-15";

export default async function main({ params }: { params: { fix?: boolean } }) {
  const found = await step(
    "Inventory",
    forEachFile({ include: ["**/*.ts", "**/*.tsx"], exclude: ["**/node_modules/**"] }, (file) => {
      const n = next();
      const root = parse(file).root();
      const route = n.routeOf(file.path);
      const unawaited = n.findRequestApis(root).filter((use) => use.access === "read");
      if (params.fix && unawaited.length) {
        try {
          commitChanges(n.awaitRequestApis(root));
        } catch (error) {
          // A use the model won't change on its own (a client component, a helper); report it.
        }
      }
      const facts = {
        path: file.path,
        route: route && `${route.router}:${route.kind} ${route.path}`,
        layouts: route?.kind === "page" ? n.layoutsOf(route).length : null,
        actions: n.findServerActions(root).map((a) => a.name ?? "(inline)"),
        handlers: n.findRouteHandlers(root).map((h) => h.method),
        unawaited: unawaited.map((u) => u.api),
        links: n.findNavigations(root).map((nav) => nav.href),
        nextImports: [...new Set(n.findNextImports(root).map((i) => i.module))],
      };
      const interesting = facts.route || facts.actions.length || facts.handlers.length || facts.unawaited.length || facts.nextImports.length;
      return interesting ? facts : undefined;
    }),
  );
  return step("Summary", () => {
    const n = next();
    const apps = n.findApps().map((app) => {
      const config = n.configOf(app.dir === "." ? "package.json" : `${app.dir}/package.json`);
      return { dir: app.dir, major: app.major, version: app.version, configWrappers: config?.wrappers ?? [], boundary: n.middlewareOf(`${app.dir}/package.json`)?.file ?? null };
    });
    const count = (pick: (f: (typeof found.outputs)[number]) => unknown) => found.outputs.filter((f) => pick(f)).length;
    const byModule: Record<string, number> = {};
    for (const f of found.outputs) for (const m of f.nextImports) byModule[m] = (byModule[m] ?? 0) + 1;
    return {
      apps,
      routes: count((f) => f.route),
      pages: count((f) => f.route?.includes(":page ")),
      routeHandlers: count((f) => f.handlers.length),
      serverActionFiles: count((f) => f.actions.length),
      unawaitedRequestApis: found.outputs.flatMap((f) => f.unawaited.map((api) => `${f.path}: ${api}`)),
      literalLinks: found.outputs.reduce((sum, f) => sum + f.links.length, 0),
      filesImporting: byModule,
    };
  });
}
