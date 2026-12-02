import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep } from "./helpers.ts";
import { AUTH, CLIENT } from "./fixtures.ts";

const read = async (files: Record<string, string>, body: string) => (await inStep(app(files), body)).output;

test("an auth instance records its const, adapter and adapter provider", async () => {
  const out = await read({ "src/auth.ts": AUTH }, `return betterAuth().findAuthInstances(parseFile("src/auth.ts")).map((i) => [i.nameNode.text(), i.adapter, i.provider]);`);
  assert.deepEqual(out, [["baseAuth", "drizzle", "pg"]]);
});

test("betterAuth() is recognized through its import binding, not its name", async () => {
  const out = await read(
    {
      "src/a.ts": `import { betterAuth as createAuth } from "better-auth";\nexport const auth = createAuth({});\n`,
      "src/b.ts": `const betterAuth = (o) => o;\nexport const fake = betterAuth({});\n`,
    },
    `const { findAuthInstances } = betterAuth(); return ["src/a.ts", "src/b.ts"].map((f) => findAuthInstances(parseFile(f)).length);`,
  );
  assert.deepEqual(out, [1, 0]);
});

test("a client records the UI library its createAuthClient comes from", async () => {
  const out = await read(
    { "src/react.ts": CLIENT, "src/vanilla.ts": `import { createAuthClient } from "better-auth/client";\nexport const client = createAuthClient();\n` },
    `const { findAuthClients } = betterAuth(); return ["src/react.ts", "src/vanilla.ts"].map((f) => findAuthClients(parseFile(f))[0].framework);`,
  );
  assert.deepEqual(out, ["react", "vanilla"]);
});

test("plugins list each built-in plugin's export and module, server and client", async () => {
  const out = await read(
    { "src/auth.ts": AUTH, "src/auth-client.ts": CLIENT },
    `const { findPlugins } = betterAuth();
     return ["src/auth.ts", "src/auth-client.ts"].flatMap((f) => findPlugins(parseFile(f))).filter((p) => p.builtIn).map((p) => [p.side, p.name, p.module]);`,
  );
  assert.deepEqual(out, [
    ["server", "nextCookies", "better-auth/next-js"],
    ["server", "admin", "better-auth/plugins"],
    ["server", "organization", "better-auth/plugins"],
    ["server", "sso", "@better-auth/sso"],
    ["client", "adminClient", "better-auth/client/plugins"],
    ["client", "organizationClient", "better-auth/client/plugins"],
    ["client", "ssoClient", "@better-auth/sso/client"],
  ]);
});

test("a plugin of the app's own is listed with the module it's imported from", async () => {
  const out = await read({ "src/auth.ts": AUTH }, `return betterAuth().findPlugins(parseFile("src/auth.ts")).filter((p) => !p.builtIn).map((p) => [p.name, p.module]);`);
  assert.deepEqual(out, [["desktopAuth", "./desktop-auth"]]);
});

test("optionOf reads a nested option of an instance or a plugin", async () => {
  const out = await read(
    { "src/auth.ts": AUTH },
    `const { findAuthInstances, pluginOf, optionOf } = betterAuth();
     const auth = findAuthInstances(parseFile("src/auth.ts"))[0];
     return [optionOf(auth, "session.cookieCache.maxAge").text(), optionOf(pluginOf(auth, "sso"), "domainVerification.enabled").text()];`,
  );
  assert.deepEqual(out, ["60", "true"]);
});

test("social providers list each provider with its client id", async () => {
  const out = await read({ "src/auth.ts": AUTH }, `return betterAuth().findSocialProviders(parseFile("src/auth.ts")).map((p) => [p.provider, p.clientIdNode.text()]);`);
  assert.deepEqual(out, [["github", "env.GITHUB_ID"], ["gitlab", "env.GITLAB_ID"]]);
});

test("a server API call resolves its auth across files and through a wrapper call", async () => {
  const out = await read(
    { "src/auth.ts": AUTH, "src/session.ts": `import { auth } from "./auth";\nexport const get = async () => auth.api.getActiveMember({ headers: await headers() });\n` },
    `return betterAuth().findApiCalls(parseFile("src/session.ts")).map((c) => [c.endpoint, c.headersNode.text(), c.instanceNode.getRoot().relativeFilename()]);`,
  );
  assert.deepEqual(out, [["getActiveMember", "await headers()", "src/auth.ts"]]);
});

test("an .api call on something that isn't an auth instance isn't an API call", async () => {
  const out = await read({ "src/x.ts": `const client = makeClient();\nclient.api.getSession({});\n` }, `return betterAuth().findApiCalls(parseFile("src/x.ts")).length;`);
  assert.equal(out, 0);
});

test("client calls give their path from the client, through nested methods and destructured exports", async () => {
  const out = await read(
    {
      "src/auth-client.ts": CLIENT,
      "src/Login.tsx": `import { authClient, signIn } from "./auth-client";
export function Login() {
  const { data } = authClient.useSession();
  return <button onClick={() => { signIn.social({ provider: "github" }); authClient.organization.setActive({ organizationId: data.org }); }} />;
}
`,
    },
    `return betterAuth().findClientCalls(parseFile("src/Login.tsx")).map((c) => [c.method, c.hook]);`,
  );
  assert.deepEqual(out, [["useSession", true], ["signIn.social", false], ["organization.setActive", false]]);
});

test("session calls list server and client session reads in source order", async () => {
  const out = await read(
    {
      "src/auth.ts": AUTH,
      "src/auth-client.ts": CLIENT,
      "src/page.tsx": `import { auth } from "./auth";
import { authClient } from "./auth-client";
export const load = () => auth.api.getSession({ headers: req.headers });
export const Nav = () => authClient.useSession();
`,
    },
    `return betterAuth().findSessionCalls(parseFile("src/page.tsx")).map((c) => [c.side, c.method, c.headersNode?.text() ?? null]);`,
  );
  assert.deepEqual(out, [["server", "getSession", "req.headers"], ["client", "useSession", null]]);
});

test("request hooks give the paths their handler checks, with startsWith as a prefix", async () => {
  const out = await read({ "src/auth.ts": AUTH }, `return betterAuth().findRequestHooks(parseFile("src/auth.ts")).map((h) => [h.timing, h.paths]);`);
  assert.deepEqual(out, [["before", ["/oauth2/register", "/organization/*"]], ["after", ["/callback/:id"]]]);
});

test("database hooks give their model, operation and timing", async () => {
  const out = await read({ "src/auth.ts": AUTH }, `return betterAuth().findDatabaseHooks(parseFile("src/auth.ts")).map((h) => [h.model, h.operation, h.timing]);`);
  assert.deepEqual(out, [["user", "create", "before"], ["user", "create", "after"], ["session", "create", "before"]]);
});

test("an endpoint of a plugin of the app's own gives its key, path, method, plugin id and session requirement", async () => {
  const out = await read(
    {
      "src/desktop.ts": `import { createAuthEndpoint, sessionMiddleware } from "better-auth/api";
export const desktopAuth = () => ({
  id: "desktop",
  endpoints: {
    approveDesktop: createAuthEndpoint("/desktop/approve", { method: "POST", use: [sessionMiddleware] }, async (ctx) => ctx.json({})),
  },
});
`,
    },
    `return betterAuth().findEndpoints(parseFile("src/desktop.ts")).map((e) => [e.key, e.path, e.method, e.pluginId, e.requiresSession]);`,
  );
  assert.deepEqual(out, [["approveDesktop", "/desktop/approve", "POST", "desktop", true]]);
});

const PERMISSIONS = `import { createAccessControl } from "better-auth/plugins/access";
import { adminAc, defaultStatements } from "better-auth/plugins/organization/access";
const statement = { ...defaultStatements, project: ["create", "delete"] } as const;
export const ac = createAccessControl(statement);
export const admin = ac.newRole({ ...adminAc.statements, project: ["create", "delete"] });
export const viewer = ac.newRole({ project: [] });
`;

test("an access control gives its static resources and the statements it spreads", async () => {
  const out = await read({ "src/permissions.ts": PERMISSIONS }, `const [ac] = betterAuth().findAccessControls(parseFile("src/permissions.ts")); return [ac.resources, ac.extends];`);
  assert.deepEqual(out, [{ project: ["create", "delete"] }, ["defaultStatements"]]);
});

test("roles give their name, permissions and spread statements", async () => {
  const out = await read({ "src/permissions.ts": PERMISSIONS }, `return betterAuth().findRoles(parseFile("src/permissions.ts")).map((r) => [r.name, r.permissions, r.extends]);`);
  assert.deepEqual(out, [["admin", { project: ["create", "delete"] }, ["adminAc.statements"]], ["viewer", { project: [] }, []]]);
});

test("handlers list framework handlers and auth.handler with the instance they mount", async () => {
  const out = await read(
    {
      "src/auth.ts": AUTH,
      "src/route.ts": `import { toNextJsHandler } from "better-auth/next-js";\nimport { auth } from "./auth";\nexport const { GET, POST } = toNextJsHandler(auth);\n`,
      "src/server.ts": `import { auth } from "./auth";\napp.on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw));\n`,
    },
    `const { findHandlers } = betterAuth(); return ["src/route.ts", "src/server.ts"].flatMap((f) => findHandlers(parseFile(f))).map((h) => [h.framework, h.instanceNode !== null]);`,
  );
  assert.deepEqual(out, [["next-js", true], ["fetch", true]]);
});
