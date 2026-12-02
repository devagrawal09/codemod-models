// The functions Next.js itself calls, as entry-point rules for entryPoints(lang, { rules }).
import type { EntryPointRule } from "codemod/ast-grep";
import { APP_FILE_KINDS } from "./paths.ts";
import { findApps, MAJORS, type NextApp, type NextOptions } from "./project.ts";

const HTTP_METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];
const METADATA_FILES = ["sitemap", "robots", "manifest", "opengraph-image", "twitter-image", "icon", "apple-icon"];

/** The rules for one app. Rule globs have no `{a,b}`, so each name and extension is its own rule. */
function rulesFor(app: NextApp): EntryPointRule[] {
  const rules: EntryPointRule[] = [];
  const each = (dir: string, names: readonly string[], exports: string[], kind: string) => {
    for (const name of names) {
      for (const ext of app.pageExtensions) {
        rules.push({ files: `${dir}/**/${name}.${ext}`, exports, kind });
      }
    }
  };
  if (app.appDir) {
    each(app.appDir, APP_FILE_KINDS.filter((k) => k !== "route"), ["default"], "next:component");
    each(app.appDir, ["page", "layout"], ["generateMetadata", "generateViewport", "generateStaticParams"], "next:metadata");
    each(app.appDir, ["route"], HTTP_METHODS, "next:route-handler");
    each(app.appDir, METADATA_FILES, ["default", "generateImageMetadata", "generateSitemaps"], "next:metadata-route");
  }
  if (app.pagesDir) {
    each(app.pagesDir, ["*"], ["default"], "next:component");
    each(app.pagesDir, ["*"], ["getServerSideProps", "getStaticProps", "getStaticPaths"], "next:data");
  }
  const root = app.dir === "." ? "" : `${app.dir}/`;
  for (const base of [root, `${root}src/`]) {
    for (const ext of app.pageExtensions) {
      for (const name of MAJORS[app.major].boundaryFiles) {
        rules.push({ files: `${base}${name}.${ext}`, exports: [name, "default"], kind: `next:${name}` });
      }
      rules.push({ files: `${base}instrumentation.${ext}`, exports: ["register", "onRequestError"], kind: "next:instrumentation" });
    }
  }
  return rules;
}

/**
 * Entry-point rules for every Next.js app in the target: pages, layouts and
 * other special files, route handlers, metadata functions, data functions,
 * proxy/middleware, instrumentation. A pages API route's default export
 * counts as `next:component` (a rule names files, and pages/api is under
 * pages). Server actions are not here: a `"use server"` module can be any
 * file (see `findServerActions`). A step takes one set of rules, so merge
 * these with other models' before calling `entryPoints`.
 *
 * ```ts
 * const outside = entryPoints("tsx", { rules: [...nextEntryPointRules(), ...myRules] });
 * ```
 */
export function nextEntryPointRules(options: NextOptions = {}): EntryPointRule[] {
  return findApps(options).flatMap(rulesFor);
}
