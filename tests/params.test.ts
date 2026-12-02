import assert from "node:assert/strict";
import { test } from "node:test";
import { dataRouter, declarative, fileRoutes, framework } from "./fixtures.ts";
import { query } from "./helpers.ts";

const uses = (id: string) => `return rr.findParamUses(rr.routeById(root, ${JSON.stringify(id)})).map((u) => [u.name, u.form, u.via]);`;

test("a framework route reads params in its loader and through useParams()", async () => {
  assert.deepEqual(await query(framework, "app/root.tsx", uses("routes/user")), [
    ["id", "member", "loader"],
    ["id", "shorthand", "useParams"],
  ]);
});

test("a route's params uses include its descendants' (they see the same params)", async () => {
  const body = `return rr.findParamUses(rr.routeById(root, "routes/users.$id")).map((u) => u.routeId);`;
  assert.deepEqual(await query(fileRoutes, "app/root.tsx", body), ["routes/users.$id", "routes/users.$id.edit"]);
});

test("a data route reads params in its inline loader and in the component its element renders", async () => {
  const id = `rr.routes(root).find((r) => r.path === "users/:id").id`;
  assert.deepEqual(await query(dataRouter, "src/main.tsx", `return rr.findParamUses(rr.routeById(root, ${id})).map((u) => u.via);`), ["loader", "useParams"]);
});

test("params reads cover member, subscript, destructuring and renamed keys", async () => {
  const app = {
    ...framework,
    "app/routes/user.tsx": `import { useParams } from "react-router";
export function loader(args) {
  return [args.params.id, args.params["id"]];
}
export default function User() {
  const { id: userId } = useParams();
  return userId;
}
`,
  };
  assert.deepEqual(await query(app, "app/root.tsx", `return rr.findParamUses(rr.routeById(root, "routes/user")).map((u) => u.form);`), ["member", "subscript", "key"]);
});

test("useParams() through a namespace import counts", async () => {
  assert.deepEqual(await query(declarative, "src/app.tsx", `return rr.findParamUses(rr.routes(root)[1]).map((u) => u.name);`), ["teamId"]);
});

test.describe("loader data", () => {
  test("useLoaderData() comes from the loader of the route it is in", async () => {
    const app = { ...framework, "app/routes/user.tsx": `import { useLoaderData } from "react-router";\nexport const loader = () => 1;\nexport default function User() {\n  return useLoaderData();\n}\n` };
    assert.equal(await query(app, "app/routes/user.tsx", `const s = rr.dataSourceOf(root.find({ rule: { pattern: "useLoaderData()" } })); return s.routeId + " " + s.functionNode.text();`), "routes/user () => 1");
  });

  test("useRouteLoaderData(id) comes from the loader of the route with that id", async () => {
    assert.equal(await query(fileRoutes, "app/routes/users.$id.tsx", `return rr.dataSourceOf(root.find({ rule: { kind: "call_expression", regex: "^useRouteLoaderData" } })).routeId;`), "routes/users.$id");
  });

  test("a framework route component's loaderData prop comes from its loader", async () => {
    assert.equal(await query(framework, "app/routes/user.tsx", `return rr.dataSourceOf(root.find({ rule: { kind: "shorthand_property_identifier_pattern", regex: "^loaderData$" } })).functionNode.field("name").text();`), "loader");
  });
});
