import { test } from "node:test";
import assert from "node:assert/strict";
import { fileForRoutePath, fullPathOfId, paramsOfId, routeIdOfFile, toOfId } from "../src/paths.ts";

const naming = { indexToken: "index", routeToken: "route", ignorePrefix: "-" };

// Each row is what @tanstack/router-generator 1.169.0 writes for the file:
// the createFileRoute id, and the route's full path and `to` in routeTree.gen.ts.
const GENERATED: [file: string, id: string, fullPath: string, to: string][] = [
  ["index.tsx", "/", "/", "/"],
  ["about.tsx", "/about", "/about", "/about"],
  ["posts/route.tsx", "/posts", "/posts", "/posts"],
  ["posts/index.tsx", "/posts/", "/posts/", "/posts"],
  ["posts/$postId.tsx", "/posts/$postId", "/posts/$postId", "/posts/$postId"],
  ["posts_.$postId.edit.tsx", "/posts_/$postId/edit", "/posts/$postId/edit", "/posts/$postId/edit"],
  ["users.index.tsx", "/users/", "/users/", "/users"],
  ["_auth.tsx", "/_auth", "", ""],
  ["_auth/dashboard.tsx", "/_auth/dashboard", "/dashboard", "/dashboard"],
  ["_auth/settings/index.tsx", "/_auth/settings/", "/settings/", "/settings"],
  ["app/_layout.tsx", "/app/_layout", "", ""],
  ["app/_layout/inbox.tsx", "/app/_layout/inbox", "/app/inbox", "/app/inbox"],
  ["(marketing)/pricing.tsx", "/(marketing)/pricing", "/pricing", "/pricing"],
  ["(marketing)/blog/index.tsx", "/(marketing)/blog/", "/blog/", "/blog"],
  ["files.$.tsx", "/files/$", "/files/$", "/files/$"],
  ["docs/{-$lang}/guide.tsx", "/docs/{-$lang}/guide", "/docs/{-$lang}/guide", "/docs/{-$lang}/guide"],
  ["[robots].txt.tsx", "/robots/txt", "/robots/txt", "/robots/txt"],
  ["script[.]js.tsx", "/script.js", "/script.js", "/script.js"],
  ["app/route.lazy.tsx", "/app", "/app", "/app"],
];

test("file names give the ids, full paths and link targets the generator writes", () => {
  const got = GENERATED.map(([file]) => {
    const id = routeIdOfFile(file, naming)!.id;
    return [file, id, fullPathOfId(id), toOfId(id)];
  });
  assert.deepEqual(got, GENERATED);
});

test("files under the ignore prefix are not routes", () => {
  assert.deepEqual(["-components/Button.tsx", "posts/-utils.ts", "README.md"].map((f) => routeIdOfFile(f, naming)), [null, null, null]);
});

test("params come from $ segments, splats and optional segments", () => {
  assert.deepEqual(paramsOfId("/docs/{-$lang}/$section/files/$"), ["lang", "section", "_splat"]);
});

test("a new route nests by directory, with index and route tokens", () => {
  assert.deepEqual(
    [fileForRoutePath("/posts/$postId/edit", naming), fileForRoutePath("/posts/", naming), fileForRoutePath("/posts", naming, { layout: true })],
    [
      { file: "posts/$postId/edit.tsx", id: "/posts/$postId/edit" },
      { file: "posts/index.tsx", id: "/posts/" },
      { file: "posts/route.tsx", id: "/posts" },
    ],
  );
});
