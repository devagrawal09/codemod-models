import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

test("export from a known asymmetric maker is live even when its family is unknown", { skip: !CLI }, () => {
  const output = run("../workflow.ts", "fixtures/operation-proofs", { output: "full" });
  const live = output.report.findings.filter((f: any) => f.file === "exports.js" && f.operation === "key-export" && f.verdict !== "rejected");
  assert.deepEqual(live.map((f: any) => [f.line, f.api]), [[5, "node:crypto.createPrivateKey().export"]]);
});

test("OIDC-shaped metadata, thumbprint and hook lookalikes do not prove public-key operations", { skip: !CLI }, () => {
  const output = run("../workflow.ts", "fixtures/operation-proofs", { output: "full" });
  const live = output.report.findings.filter((f: any) => f.file === "oidc-boundaries.js" && f.verdict !== "rejected");
  assert.deepEqual(live.map((f: any) => [f.line, f.api, f.operation]).sort((a: any, b: any) => a[0] - b[0]), [
    [5, "node:crypto.createPrivateKey", "key-import"],
    [6, "node:crypto.X509Certificate", "cert-parse"],
    [7, "node:crypto.X509Certificate().verify", "cert-verify"],
    [8, "node:crypto.createPrivateKey().export", "key-export"],
    [9, "jose.calculateJwkThumbprint", "other"],
  ]);
});

test("wrapper headers account for caller-supplied spreads and their precedence", { skip: !CLI }, () => {
  const output = run("../workflow.ts", "fixtures/operation-proofs", { output: "full" });
  const live = output.report.findings.filter((f: any) => f.file === "sign.js" && f.wrapper?.role === "call-site" && f.verdict !== "rejected");
  assert.deepEqual(live.map((f: any) => [f.line, f.asset.family]).sort((a: any, b: any) => a[0] - b[0]), [
    [10, "ECDSA"], [11, "unknown"], [13, "RSA"], [16, "ECDSA"], [25, "unknown"],
  ]);
});
