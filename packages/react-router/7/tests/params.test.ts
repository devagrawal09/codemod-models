import assert from "node:assert/strict";
import { test } from "node:test";
import { framework } from "./fixtures.ts";
import { query } from "./helpers.ts";

const uses = (id: string) => `return rr.findParamUses(rr.routeById(root, ${JSON.stringify(id)})).map((u) => [u.name, u.form, u.via]);`;

test("a framework route reads params in its loader and through useParams()", async () => {
  assert.deepEqual(await query(framework, "app/root.tsx", uses("routes/user")), [
    ["id", "member", "loader"],
    ["id", "shorthand", "useParams"],
  ]);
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

test.describe("loader data", () => {
  test("useLoaderData() comes from the loader of the route it is in", async () => {
    const app = { ...framework, "app/routes/user.tsx": `import { useLoaderData } from "react-router";\nexport const loader = () => 1;\nexport default function User() {\n  return useLoaderData();\n}\n` };
    assert.equal(await query(app, "app/routes/user.tsx", `const s = rr.dataSourceOf(root.find({ rule: { pattern: "useLoaderData()" } })); return s.routeId + " " + s.functionNode.text();`), "routes/user () => 1");
  });

  test("a framework route component's loaderData prop comes from its loader", async () => {
    assert.equal(await query(framework, "app/routes/user.tsx", `return rr.dataSourceOf(root.find({ rule: { kind: "shorthand_property_identifier_pattern", regex: "^loaderData$" } })).functionNode.field("name").text();`), "loader");
  });
});
