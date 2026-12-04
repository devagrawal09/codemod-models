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
    "POST /users": "needs_review",
    "POST /users/session": "no-action",
    "GET /articles": "no-action",
    "POST /articles": "guarded",
    "PUT /articles/:id": "guarded",
    "DELETE /articles/:id": "guarded",
    "POST /articles/:id/share": "needs_review",
    "GET /api/widgets": "no-action",
    "POST /api/widgets": "needs_review",
    "DELETE /api/admin/users/:id": "guarded",
  });
  const review = output.findings.find((finding: { message: string }) => finding.message.startsWith("POST /users:"));
  assert.match(review.message, /`session\(\)`/);
  assert.doesNotMatch(review.message, /helmet|cors|morgan|cookieParser|passport/);
});
