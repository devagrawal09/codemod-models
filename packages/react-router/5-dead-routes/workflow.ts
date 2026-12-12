// codemod run . : lists every <Route> of each React Router 5 app and the ones
// no link in the app reaches. With --param remove=true it also removes those
// routes. Also protects possible navigation through v5's injected history prop.
import { parse } from "codemod/ast-grep";
import { files } from "codemod/files";
import { commitChanges, step } from "codemod/workflow";
import { reactRouter } from "@codemod-models/react-router-5";

interface Row {
  file: string;
  line: number;
  path: string | null;
  exact: boolean | null;
  links: number;
}

/** Possible route-prop uses, not proven links. False positives only prevent deletion. */
function possibleHistoryUrls(dir: string): { urls: Set<string>; unknown: boolean } {
  const urls = new Set<string>();
  let unknown = false;
  const prefix = dir === "." ? "" : `${dir}/`;
  for (const path of files.list(`${prefix}**/*.{tsx,ts,jsx,js,mjs,cjs,mts,cts}`)) {
    if (/(?:^|\/)(?:node_modules|dist|build)\//.test(path) || /\.d\.[mc]?ts$/.test(path)) continue;
    const text = files.read(path);
    // A component that gets route props doesn't need to import React Router.
    if (!text.includes("history")) continue;
    const root = parse({ path, text }, { language: /\.[mc]?ts$/.test(path) ? "typescript" : "tsx" }).root();
    for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
      const member = call.field("function");
      if (member?.kind() !== "member_expression" || !/^(push|replace)$/.test(member.field("property")?.text() ?? "")) continue;
      const receiver = member.field("object");
      if (!receiver || (receiver.text() !== "history" && (receiver.kind() !== "member_expression" || receiver.field("property")?.text() !== "history"))) continue;
      const arg = call.field("arguments")?.children().find((n) => n.isNamed() && n.kind() !== "comment");
      const url = arg?.kind() === "string" ? arg.text().slice(1, -1) : "";
      if (/^\/(?!\/)[^\s\\]*$/.test(url)) urls.add(url);
      else unknown = true;
    }
  }
  return { urls, unknown };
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
      const history = possibleHistoryUrls(app.dir);
      const possiblyReached = new Set(Array.from(history.urls).flatMap((url) => rr.routesForUrl(at, url).map((r) => r.id)));
      for (const route of rr.routes(at)) {
        const row: Row = { file: route.file, line: route.node.range().start.line + 1, path: route.path, exact: route.exact, links: rr.linksTo(route).length };
        routes.push(row);
        // A catch-all, a dynamic path or "/" can be reached without a link: by typing a URL, by redirect, by the app opening.
        if (route.path === null || route.path === "/" || route.dynamicPath || row.links > 0 || history.unknown || possiblyReached.has(route.id)) continue;
        dead.push(row);
        if (!remove) continue;
        // The report already checked the app's links; don't scan them again for every removal.
        if (rr.canRemoveRoute(route, { keepLinks: true })) commitChanges(rr.removeRoute(route, { keepLinks: true }));
        else kept.push(`${row.file}:${row.line}`);
      }
      const skipped = rr.appOf(at).skipped.map((s) => s.reason);
      if (history.unknown) skipped.push("Possible history prop navigation with an unknown destination; not reporting or removing routes as dead.");
      out.push({ app: app.dir, routes, dead, kept, skipped });
    }
    return out;
  });
}
