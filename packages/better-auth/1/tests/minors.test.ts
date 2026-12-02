import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep, stepError } from "./helpers.ts";

const MOVE = `const m = betterAuth(); const root = parseFile("src/auth.ts"); commitChanges(m.moveImports(m.findMovedImports(root))); return m.findMovedImports(root).map((i) => i.package);`;

test("on 1.4 or later, an import whose names all moved gets the new module", async () => {
  const run = await inStep(app({ "src/auth.ts": `import { sso as ssoPlugin } from "better-auth/plugins/sso";\n` }, { "better-auth": "1.4.22" }), MOVE);
  assert.equal(run.changes["src/auth.ts"], `import { sso as ssoPlugin } from "@better-auth/sso";\n`);
});

test("a moved name leaves an import that keeps others, in a new import after it", async () => {
  const run = await inStep(app({ "src/auth.ts": `import { apiKey, organization } from "better-auth/plugins";\n` }, { "better-auth": "1.7.16" }), MOVE);
  assert.equal(run.changes["src/auth.ts"], `import { organization } from "better-auth/plugins";\nimport { apiKey } from "@better-auth/api-key";\n`);
});

test("client imports that move to different packages split into one import each", async () => {
  const run = await inStep(app({ "src/c.ts": `import { passkeyClient, ssoClient } from "better-auth/client/plugins";\n` }, { "better-auth": "1.7.16" }), MOVE.replace("src/auth.ts", "src/c.ts"));
  assert.equal(run.changes["src/c.ts"], `import { passkeyClient } from "@better-auth/passkey/client";\nimport { ssoClient } from "@better-auth/sso/client";\n`);
});

test("a moved import names the package to declare", async () => {
  const run = await inStep(app({ "src/auth.ts": `import { passkey } from "better-auth/plugins/passkey";\n` }, { "better-auth": "1.7.16" }), `const m = betterAuth(); return m.findMovedImports(parseFile("src/auth.ts")).map((i) => [i.package, i.since]);`);
  assert.deepEqual(run.output, [["@better-auth/passkey", "1.4"]]);
});

test("before the minor it moved in, an import stays", async () => {
  const run = await inStep(app({ "src/auth.ts": `import { passkey } from "better-auth/plugins/passkey";\n` }, { "better-auth": "1.3.34" }), MOVE);
  assert.deepEqual(run.output, []);
});

test("forgetPassword is found on the server API and the client, and renamed to requestPasswordReset", async () => {
  const run = await inStep(
    app({
      "src/auth.ts": `import { betterAuth } from "better-auth";\nexport const auth = betterAuth({});\n`,
      "src/client.ts": `import { createAuthClient } from "better-auth/react";\nexport const authClient = createAuthClient();\n`,
      "src/reset.ts": `import { auth } from "./auth";
import { authClient } from "./client";
export const server = (email) => auth.api.forgetPassword({ body: { email } });
export const browser = (email) => authClient.forgetPassword({ email, redirectTo: "/reset" });
`,
    }),
    `const m = betterAuth();
     const renamed = m.findRenamedCalls(parseFile("src/reset.ts"));
     commitChanges(renamed.flatMap((r) => r.side === "server" ? m.renameApiCall(r.call, r.to) : m.renameClientCall(r.call, r.to)));`,
  );
  assert.equal(
    run.changes["src/reset.ts"],
    `import { auth } from "./auth";
import { authClient } from "./client";
export const server = (email) => auth.api.requestPasswordReset({ body: { email } });
export const browser = (email) => authClient.requestPasswordReset({ email, redirectTo: "/reset" });
`,
  );
});

test("renaming a client call through a destructured name throws", async () => {
  const error = await stepError(
    app({
      "src/client.ts": `import { createAuthClient } from "better-auth/react";\nexport const { forgetPassword } = createAuthClient();\n`,
      "src/reset.ts": `import { forgetPassword } from "./client";\nforgetPassword({ email: "a@b.c" });\n`,
    }),
    `const m = betterAuth(); const [r] = m.findRenamedCalls(parseFile("src/reset.ts")); m.renameClientCall(r.call, r.to);`,
  );
  assert.match(error, /the forgetPassword\(\) at src\/reset\.ts:2 calls a destructured name/);
});
