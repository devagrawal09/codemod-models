// codemod run . : lists every <Route> of each React Router 5 app and the ones
// no link in the app reaches. With --param remove=true it also removes those
// routes. Built only on @codemod-models/react-router-5.
import { commitChanges, step } from "codemod/workflow";
import { reactRouter } from "@codemod-models/react-router-5";

interface Row {
  file: string;
  line: number;
  path: string | null;
  exact: boolean | null;
  links: number;
}

export default async function main({ params }: { params?: Record<string, unknown> } = {}) {
  const remove = params?.remove === true || params?.remove === "true";
  return step("Find routes no link reaches", () => {
    const rr = reactRouter();
    const out = [];
    for (const app of rr.findApps()) {
      const at = app.dir === "." ? "package.json" : `${app.dir}/package.json`;
      const routes: Row[] = [];
      const dead: Row[] = [];
      const kept: string[] = [];
      for (const route of rr.routes(at)) {
        const row: Row = { file: route.file, line: route.node.range().start.line + 1, path: route.path, exact: route.exact, links: rr.linksTo(route).length };
        routes.push(row);
        // A catch-all, a dynamic path or "/" can be reached without a link: by typing a URL, by redirect, by the app opening.
        if (route.path === null || route.path === "/" || route.dynamicPath || row.links > 0) continue;
        dead.push(row);
        if (!remove) continue;
        if (rr.canRemoveRoute(route)) commitChanges(rr.removeRoute(route));
        else kept.push(`${row.file}:${row.line}`);
      }
      out.push({ app: app.dir, routes, dead, kept, skipped: rr.appOf(at).skipped.map((s) => s.reason) });
    }
    return out;
  });
}
