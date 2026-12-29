import { test } from "node:test";
import assert from "node:assert/strict";

import { apisFor, serverFnExpression, serverHandlersOption, vitePlugins } from "../src/code.ts";
import { nitroServer } from "../src/docker.ts";
import { docker, type ServerRecipe } from "@codemod-models/docker-1";

test("a server function is written with the validator method its Start version takes", () => {
  const code = { method: "POST", validator: "(id: string) => id", handler: "({ data }) => load(data)" } as const;
  assert.equal(serverFnExpression(code, apisFor("1.170.0", "@tanstack/react-start")), `createServerFn({ method: "POST" })\n  .validator((id: string) => id)\n  .handler(({ data }) => load(data))`);
  assert.equal(serverFnExpression(code, apisFor("1.140.0", "@tanstack/solid-start")), `createServerFn({ method: "POST" })\n  .inputValidator((id: string) => id)\n  .handler(({ data }) => load(data))`);
  assert.equal(serverFnExpression({ method: "GET", handler: "() => 1", callee: "fn" }, apisFor("1.170.0", "@tanstack/react-start")), `fn({ method: "GET" }).handler(() => 1)`);
});

test("server handlers are the value of a route's server option", () => {
  assert.equal(serverHandlersOption([["GET", "() => new Response()"], ["POST", "({ request }) => save(request)"]]), `{\n    handlers: {\n      GET: () => new Response(),\n      POST: ({ request }) => save(request),\n    },\n  }`);
});

test("Start's method list includes ANY, not arbitrary HTTP verbs, and has no duplicate keys", () => {
  const methods = ["PUT", "GET", "ANY", "OPTIONS", "DELETE", "HEAD", "PATCH", "POST"];
  const option = serverHandlersOption(methods.map(m => [m, `() => '${m}'`] as const));
  assert.deepEqual([...option.matchAll(/      ([A-Z]+):/g)].map(m => m[1]), methods);
  assert.throws(() => serverHandlersOption([["CONNECT", "() => null"]]), /unknown Start route method/);
  assert.throws(() => serverHandlersOption([["GET", "() => 1"], ["GET", "() => 2"]]), /duplicate method GET/);
});

test("vite.config gets the plugin of the Start package it is given, called with the options given", () => {
  assert.deepEqual(vitePlugins("@tanstack/solid-start"), {
    imports: ['import { tanstackStart } from "@tanstack/solid-start/plugin/vite";'],
    plugins: ["tanstackStart()"],
  });
  assert.deepEqual(vitePlugins("@tanstack/react-start", "{ srcDirectory: 'app' }").plugins, ["tanstackStart({ srcDirectory: 'app' })"]);
});

test("an app on the first name of a Start package is in the vinxi era, whatever its version", () => {
  assert.equal(apisFor("1.170.0", "@tanstack/start").serverRoutes, "createAPIFileRoute");
});

test("write-time Start API selection does not guess when given a range or another major", () => {
  for (const version of ["^1.170.0", "catalog:", "latest", "2.170.0"]) {
    assert.throws(() => apisFor(version, "@tanstack/react-start"), /expected an exact Start 1.x version/);
  }
  assert.equal(apisFor("1.999.0", "@tanstack/react-start").validator, "validator");
});

test("nitroServer copies and starts .output where a server recipe copied another build", () => {
  const instruction = { keyword: "COPY", text: "COPY --from=build /app/dist ./", args: "--from=build /app/dist ./", start: 0, end: 0 };
  const command = { keyword: "CMD", text: 'CMD ["node", "dist/server.js"]', args: '["node", "dist/server.js"]', start: 1, end: 1 };
  const recipe = {
    stage: { index: 0, base: "node", name: null, instructions: [instruction, command] },
    app: "apps/web/",
    sourcePrefix: "/app/",
    workdir: "/srv",
    extras: [],
    note: null,
    output: { instruction, flags: ["--from=build"], from: "build", sources: ["/app/dist"], destination: "./" },
    commands: [{ instruction: command, keyword: "CMD", form: "exec" as const, argv: ["node", "dist/server.js"] }],
  };
  assert.deepEqual(
    nitroServer([recipe], { workdirNote: "run where the app is" }).map((edit) => edit.text),
    ["COPY --from=build /app/apps/web/.output ./apps/web/.output", '# run where the app is\nWORKDIR /srv/apps/web\nCMD ["node", ".output/server/index.mjs"]'],
  );
});

test("nitroServer resolves absolute COPY destinations from the container root, not WORKDIR", () => {
  const d = docker();
  const image = d.read(`FROM node:22
WORKDIR /unrelated
COPY --from=build ["/build files/apps/web/.next/standalone", "/server files/"]
CMD ["node", "/server files/apps/web/server.js"]
`);
  const [stage] = image.stages;
  const instruction = stage!.instructions[2]!;
  const recipe: ServerRecipe = {
    stage: stage!, app: "apps/web/", sourcePrefix: "/build files/", output: d.copyOf(instruction)!,
    workdir: d.workdirAt(stage!, instruction), extras: [], commands: [d.commandOf(stage!.instructions[3]!)!], note: null,
  };
  assert.deepEqual(nitroServer([recipe]).map(e => e.text), [
    `COPY --from=build ["/build files/apps/web/.output","/server files/apps/web/.output"]`,
    'WORKDIR /server files/apps/web\nCMD ["node", ".output/server/index.mjs"]',
  ]);
});

test("nitroServer restores the output directory when WORKDIR changes after COPY", () => {
  const d = docker();
  const [stage] = d.read(`FROM node:22
WORKDIR /srv
COPY --from=build /app/.next/standalone ./
WORKDIR /elsewhere
CMD ["node", "/srv/server.js"]
`).stages;
  const copy = stage!.instructions[2]!;
  const recipe: ServerRecipe = {
    stage: stage!, app: "", sourcePrefix: "/app/", output: d.copyOf(copy)!,
    workdir: d.workdirAt(stage!, copy), extras: [], commands: [d.commandOf(stage!.instructions[4]!)!], note: null,
  };
  assert.equal(nitroServer([recipe])[1]!.text, 'WORKDIR /srv\nCMD ["node", ".output/server/index.mjs"]');
});
