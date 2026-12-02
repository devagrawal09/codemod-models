// What a path means to Next.js. Pure functions, so these run without the CLI.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  appPathForPagesFile,
  appRouteFile,
  movedHref,
  pagesRouteFile,
  parseSegment,
  relativeSpecifier,
  routeForHref,
} from "../src/paths.ts";

test("segment kinds come from their brackets and prefixes", () => {
  const kinds = ["blog", "[slug]", "[...parts]", "[[...parts]]", "(shop)", "@modal", "(..)photo", "_lib"].map((s) => parseSegment(s).kind);
  assert.deepEqual(kinds, ["static", "dynamic", "catchAll", "optionalCatchAll", "group", "slot", "intercept", "private"]);
});

test("an app router page's path leaves out groups and slots", () => {
  assert.equal(appRouteFile("app/(shop)/@modal/cart/[id]/page.tsx", "app")?.path, "/cart/[id]");
});

test("an app router file names its slot", () => {
  assert.equal(appRouteFile("app/@modal/login/page.tsx", "app")?.slot, "modal");
});

test("files under a private folder are not routes", () => {
  assert.equal(appRouteFile("app/_components/page.tsx", "app"), null);
});

test("global-error counts only at the root of the app router", () => {
  assert.deepEqual([appRouteFile("app/global-error.tsx", "app")?.kind, appRouteFile("app/x/global-error.tsx", "app")], ["global-error", null]);
});

test("a route's params are its dynamic segments, outermost first", () => {
  assert.deepEqual(appRouteFile("app/[org]/[...rest]/page.tsx", "app")?.params, ["org", "rest"]);
});

test("a pages router index file serves its folder", () => {
  assert.equal(pagesRouteFile("pages/blog/index.tsx", "pages")?.path, "/blog");
});

test("files under pages/api are API routes", () => {
  assert.equal(pagesRouteFile("pages/api/users/[id].ts", "pages")?.kind, "api");
});

test("_app, _document and _error are special files, not routes", () => {
  const kinds = ["_app", "_document", "_error", "404"].map((n) => pagesRouteFile(`pages/${n}.tsx`, "pages")?.kind);
  assert.deepEqual(kinds, ["app", "document", "error", "404"]);
});

test("a pages page moves to a page.tsx in the matching app folder", () => {
  assert.equal(appPathForPagesFile(pagesRouteFile("pages/blog/[slug].tsx", "pages")!, "app"), "app/blog/[slug]/page.tsx");
});

test("a pages API route moves to a route.ts", () => {
  assert.equal(appPathForPagesFile(pagesRouteFile("pages/api/users.tsx", "pages")!, "app"), "app/api/users/route.ts");
});

test("special pages files have no app router path", () => {
  assert.equal(appPathForPagesFile(pagesRouteFile("pages/_app.tsx", "pages")!, "app"), null);
});

test("a static route wins over a dynamic one for the same href", () => {
  const routes = ["app/blog/[slug]/page.tsx", "app/blog/new/page.tsx"].map((f) => appRouteFile(f, "app")!);
  assert.equal(routeForHref(routes, "/blog/new")?.file, "app/blog/new/page.tsx");
});

test("a dynamic route wins over a catch-all", () => {
  const routes = ["app/docs/[...parts]/page.tsx", "app/docs/[page]/page.tsx"].map((f) => appRouteFile(f, "app")!);
  assert.equal(routeForHref(routes, "/docs/intro")?.file, "app/docs/[page]/page.tsx");
});

test("a moved href keeps its dynamic values, query and hash", () => {
  assert.equal(movedHref("/blog/hello?x=1#top", "/blog/[slug]", "/posts/[slug]"), "/posts/hello?x=1#top");
});

test("a moved href keeps the path under the moved route", () => {
  assert.equal(movedHref("/settings/billing", "/settings", "/account"), "/account/billing");
});

test("an href outside the moved route doesn't move", () => {
  assert.equal(movedHref("/blogger", "/blog", "/posts"), null);
});

test("moving to a route with a param the old one lacks throws", () => {
  assert.throws(() => movedHref("/blog", "/blog", "/[org]/blog"), /org/);
});

test("relative specifiers start with ./ or ../ and drop the extension", () => {
  assert.deepEqual(
    [relativeSpecifier("app/page.tsx", "app/ui/button.tsx"), relativeSpecifier("app/blog/page.tsx", "lib/db.ts")],
    ["./ui/button", "../../lib/db"],
  );
});
