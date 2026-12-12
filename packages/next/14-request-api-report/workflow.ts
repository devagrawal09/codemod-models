// codemod run . : lists every request API use in every Next.js 14 app, per
// route: the file, the route path, the API and its line. It edits nothing.
import { forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { next } from "@codemod-models/next-14";

const EXTENSIONS = ["ts", "tsx", "js", "jsx", "mts", "mjs"];

/** One use of a request API. */
export interface RequestApiRow {
  file: string;
  /** The route's path (`/blog/[slug]`), with its router and kind; null for a file that isn't a route file. */
  route: string | null;
  api: string;
  /** `read` (synchronous, as on 14), `awaited` or `passed`; see the model's `findRequestApis`. */
  access: string;
  line: number;
}

export default async function main() {
  const apps = await step("Find Next.js 14 apps", () => next().findApps().map((app) => app.dir));
  if (!apps.length) return { apps, uses: [], routes: {} };

  const found = await step(
    "Find request APIs",
    forEachFile(
      {
        include: apps.flatMap((dir) => EXTENSIONS.map((ext) => (dir === "." ? `**/*.${ext}` : `${dir}/**/*.${ext}`))),
        exclude: ["**/node_modules/**", "**/.next/**"],
      },
      (file) => {
        // A nested app on another major is someone else's.
        const n = next({ checkVersion: false });
        if (n.appOf(file.path).major !== 14) return undefined;
        const root = parse(file).root();
        const uses = n.findRequestApis(root);
        if (!uses.length) return undefined;
        const route = n.routeOf(file.path);
        return uses.map((use): RequestApiRow => ({
          file: file.path,
          route: route && `${route.router}:${route.kind} ${route.path}`,
          api: use.api,
          access: use.access,
          line: use.node.range().start.line + 1,
        }));
      },
    ),
  );

  return step("Report", () => {
    const uses = found.outputs.flat().sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
    const routes: Record<string, RequestApiRow[]> = {};
    for (const use of uses) (routes[use.route ?? "(not a route)"] ??= []).push(use);
    return { apps, uses, routes };
  });
}
