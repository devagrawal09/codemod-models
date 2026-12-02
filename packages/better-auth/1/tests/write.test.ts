import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep, stepError } from "./helpers.ts";

const SERVER = `import { betterAuth } from "better-auth";
import { admin, organization } from "better-auth/plugins";

export const auth = betterAuth({
  plugins: [
    admin(),
    organization(),
  ],
  session: {
    expiresIn: 604800,
  },
});
`;

const AUTH = `const auth = findAuthInstances(parseFile("src/auth.ts"))[0];`;
const edit = async (source: string, body: string) => (await inStep(app({ "src/auth.ts": source }), `const m = betterAuth(); const { findAuthInstances } = m; ${AUTH} ${body}`)).changes["src/auth.ts"];

test("setOption creates the objects on a dotted path that isn't written yet", async () => {
  const out = await edit(SERVER, `commitChanges(m.setOption(auth, "session.cookieCache.maxAge", "300"));`);
  assert.match(out!, /  session: \{\n    expiresIn: 604800,\n    cookieCache: \{ maxAge: 300 \},\n  \},/);
});

test("setOption replaces an option that is written", async () => {
  const out = await edit(SERVER, `commitChanges(m.setOption(auth, "session.expiresIn", "60 * 60"));`);
  assert.match(out!, /expiresIn: 60 \* 60,/);
});

test("setOption throws when a step of the path isn't an object literal", async () => {
  const error = await stepError(
    app({ "src/auth.ts": `import { betterAuth } from "better-auth";\nexport const auth = betterAuth({ session: sessionConfig });\n` }),
    `const { findAuthInstances, setOption } = betterAuth(); ${AUTH} setOption(auth, "session.expiresIn", "1");`,
  );
  assert.match(error, /setOption\('session\.expiresIn'\): 'session' at src\/auth\.ts:2 is not an object literal/);
});

test("removeOption removes a nested option", async () => {
  const out = await edit(SERVER, `commitChanges(m.removeOption(auth, "session.expiresIn"));`);
  assert.doesNotMatch(out!, /expiresIn/);
});

test("addPlugin appends to a multiline plugins array and adds the export to the module's import", async () => {
  const out = await edit(SERVER, `commitChanges(m.addPlugin(auth, { name: "twoFactor", from: "better-auth/plugins", options: "{ issuer: 'Acme' }" }));`);
  assert.equal(
    out,
    `import { betterAuth } from "better-auth";
import { admin, organization, twoFactor } from "better-auth/plugins";

export const auth = betterAuth({
  plugins: [
    admin(),
    organization(),
    twoFactor({ issuer: 'Acme' }),
  ],
  session: {
    expiresIn: 604800,
  },
});
`,
  );
});

test("addPlugin adds a plugins array when the instance has none", async () => {
  const out = await edit(`import { betterAuth } from "better-auth";\nexport const auth = betterAuth({ appName: "Acme" });\n`, `commitChanges(m.addPlugin(auth, { name: "sso", from: "@better-auth/sso" }));`);
  assert.equal(out, `import { betterAuth } from "better-auth";\nimport { sso } from "@better-auth/sso";\nexport const auth = betterAuth({ appName: "Acme", plugins: [sso()] });\n`);
});

test("addPlugin throws when the instance already has the plugin", async () => {
  const error = await stepError(app({ "src/auth.ts": SERVER }), `const { findAuthInstances, addPlugin } = betterAuth(); ${AUTH} addPlugin(auth, { name: "admin", from: "better-auth/plugins" });`);
  assert.match(error, /addPlugin\('admin'\): the betterAuth\(\) at src\/auth\.ts:4 already has it at src\/auth\.ts:6/);
});

test("removePlugin removes the plugin and its name from an import that keeps others", async () => {
  const out = await edit(SERVER, `commitChanges(m.removePlugin(m.pluginOf(auth, "admin")));`);
  assert.match(out!, /^import \{ organization \} from "better-auth\/plugins";$/m);
});

test("removePlugin removes an import left with no names", async () => {
  const out = await edit(
    `import { betterAuth } from "better-auth";\nimport { sso } from "@better-auth/sso";\nexport const auth = betterAuth({ plugins: [sso()] });\n`,
    `commitChanges(m.removePlugin(m.pluginOf(auth, "sso")));`,
  );
  assert.equal(out, `import { betterAuth } from "better-auth";\nexport const auth = betterAuth({ plugins: [] });\n`);
});

const PERMISSIONS = `import { createAccessControl } from "better-auth/plugins/access";
export const ac = createAccessControl({ project: ["create", "delete"] });
export const developer = ac.newRole({ project: ["create"] });
`;

test("addPermission adds the actions a role is missing on a resource", async () => {
  const run = await inStep(app({ "src/p.ts": PERMISSIONS }), `const m = betterAuth(); const [role] = m.findRoles(parseFile("src/p.ts")); commitChanges(m.addPermission(role, "project", ["create", "delete"]));`);
  assert.match(run.changes["src/p.ts"]!, /ac\.newRole\(\{ project: \["create", "delete"\] \}\)/);
});

test("addPermission adds a resource the role doesn't have", async () => {
  const run = await inStep(app({ "src/p.ts": PERMISSIONS }), `const m = betterAuth(); const [role] = m.findRoles(parseFile("src/p.ts")); commitChanges(m.addPermission(role, "billing", ["read"]));`);
  assert.match(run.changes["src/p.ts"]!, /ac\.newRole\(\{ project: \["create"\], billing: \["read"\] \}\)/);
});

test("addStatement declares a resource in the access control's statement", async () => {
  const run = await inStep(app({ "src/p.ts": PERMISSIONS }), `const m = betterAuth(); const [ac] = m.findAccessControls(parseFile("src/p.ts")); commitChanges(m.addStatement(ac, "billing", ["read", "update"]));`);
  assert.match(run.changes["src/p.ts"]!, /createAccessControl\(\{ project: \["create", "delete"\], billing: \["read", "update"\] \}\)/);
});
