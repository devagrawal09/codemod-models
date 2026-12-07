import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

const skip = CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI";

test("an Express app whose routes are registered in another file, on an app passed as a parameter, with controllers by reference", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/mvc-app", { name: "mvc-app" });
  const verdicts = Object.fromEntries([...output.findings, ...output.cleared, ...output.unknown].map((finding: { message: string; verdict: string }) => [finding.message.split(": ")[0], finding.verdict]));
  for (const route of output.noAction) verdicts[route.label] = "no-action";
  assert.deepEqual(verdicts, {
    "GET /login": "no-action",
    "POST /users": "unguarded",
    "POST /users/session": "no-action",
    "GET /articles": "no-action",
    "POST /articles": "guarded",
    "PUT /articles/:id": "guarded",
    "DELETE /articles/:id": "guarded",
    "POST /articles/:id/share": "unguarded",
    "GET /api/widgets": "no-action",
    "POST /api/widgets": "unguarded",
    "DELETE /api/admin/users/:id": "guarded",
  });
  const open = output.findings.find((finding: { message: string }) => finding.message.startsWith("POST /users:"));
  assert.equal(open.verdict, "unguarded");
  assert.equal(output.findings.filter((finding: { verdict: string }) => finding.verdict === "needs_review").length, 0);
});
