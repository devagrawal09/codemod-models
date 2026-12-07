import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { pyModels } from "../src/py-models.ts";
import { auditSource, type PyUse } from "../src/python.ts";
import { CLI, run } from "./harness.ts";

const model = "djangorestframework-simplejwt";
const familyByLine = [
  [4, "key-import", "RSA"], [5, "jwt-sign", "RSA"], [6, "jwt-verify", "RSA"],
  [7, "key-import", "ECDSA"], [8, "key-import", "ECDSA"], [9, "jwt-verify", "ECDSA"],
  [10, "key-import", "RSA"], [11, "key-import", "RSA"],
  [12, "key-import", "EdDSA"], [12, "jwt-sign", "EdDSA"],
  [14, "key-import", "symmetric"], [15, "jwt-sign", "symmetric"], [16, "jwt-verify", "symmetric"],
  [17, "key-import", "symmetric"], [17, "jwt-sign", "symmetric"],
  [18, "key-import", "symmetric"], [18, "key-import", "symmetric"],
];

function check(uses: PyUse[]) {
  assert.deepEqual(uses.map(({ line, operation, family }) => [line, operation, family]), familyByLine);
  assert.ok(uses.every((use) => use.api.startsWith(`${model}.backends.TokenBackend`)));
  assert.ok(uses.filter(({ line }) => line >= 14).every(({ proposed }) => proposed === "out_of_scope"));
  const evidence = uses.find(({ line }) => line === 9)!.algorithmSource;
  assert.match(evidence.how, /rest_framework_simplejwt\.backends\.TokenBackend at backend\.py:7/);
  assert.equal(evidence.keyOrigin, undefined);
}

test("SimpleJWT tracks asymmetric TokenBackend operations while excluding HMAC and local namesakes", () => {
  const source = readFileSync(new URL("fixtures/python-simplejwt/backend.py", import.meta.url), "utf8");
  const scan = auditSource("backend.py", source, pyModels.flatMap((model) => model().security()));
  assert.deepEqual(scan.models, [model]);
  assert.deepEqual(scan.notInApiTable, []);
  check(scan.uses);
});

test("Python workflow reports SimpleJWT public-key use but not HMAC or local classes", { skip: !CLI }, () => {
  const out = run("../workflow.ts", "fixtures/python-simplejwt", { output: "full" });
  assert.deepEqual(out.coverage.failures.python ?? [], []);
  assert.deepEqual(out.coverage.models.used, [model]);
  assert.deepEqual(out.coverage.models.notInApiTable, []);
  check(out.observations.uses);
  const findings = out.report.findings.filter(({ file }: { file: string }) => file === "backend.py");
  assert.ok(findings.some(({ line, operation }: PyUse) => line === 5 && operation === "jwt-sign"));
  assert.ok(findings.some(({ line, operation }: PyUse) => line === 9 && operation === "jwt-verify"));
  assert.ok(findings.every(({ line }: PyUse) => line < 14));
});
