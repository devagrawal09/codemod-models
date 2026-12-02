import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, symlinkSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { runWorkflow } from "codemod/testing";
import { app } from "./helpers.ts";

const EXAMPLE = fileURLToPath(new URL("../examples/keep-current/", import.meta.url));
/** The nearest node_modules/codemod above the package: its own, or the workspace root's. */
let codemod = fileURLToPath(new URL("..", import.meta.url));
while (!existsSync(`${codemod}/node_modules/codemod`) && dirname(codemod) !== codemod) codemod = dirname(codemod);
for (const [name, target] of [["@codemod-models/better-auth-1", fileURLToPath(new URL("..", import.meta.url))], ["codemod", `${codemod}/node_modules/codemod`]] as const) {
  const link = `${EXAMPLE}node_modules/${name}`;
  if (lstatSync(link, { throwIfNoEntry: false })) continue;
  mkdirSync(dirname(link), { recursive: true });
  symlinkSync(target, link, "dir");
}

test("the keep-current example moves a 1.7 app's passkey imports, declares @better-auth/passkey and renames forgetPassword", async () => {
  const run = await runWorkflow(`${EXAMPLE}workflow.ts`, {
    host: "quickjs",
    target: app({
      "src/auth.ts": `import { betterAuth } from "better-auth";
import { passkey } from "better-auth/plugins/passkey";
export const auth = betterAuth({ plugins: [passkey()] });
`,
      "src/client.ts": `import { createAuthClient } from "better-auth/react";
import { passkeyClient } from "better-auth/client/plugins";
export const authClient = createAuthClient({ plugins: [passkeyClient()] });
export const reset = (email: string) => authClient.forgetPassword({ email, redirectTo: "/reset" });
`,
    }),
  });
  assert.deepEqual({ ...run.changes, "package.json": JSON.parse(run.changes["package.json"]!).dependencies }, {
    "package.json": { "better-auth": "1.7.16", "@better-auth/passkey": "1.7.16" },
    "src/auth.ts": `import { betterAuth } from "better-auth";
import { passkey } from "@better-auth/passkey";
export const auth = betterAuth({ plugins: [passkey()] });
`,
    "src/client.ts": `import { createAuthClient } from "better-auth/react";
import { passkeyClient } from "@better-auth/passkey/client";
export const authClient = createAuthClient({ plugins: [passkeyClient()] });
export const reset = (email: string) => authClient.requestPasswordReset({ email, redirectTo: "/reset" });
`,
  });
});
