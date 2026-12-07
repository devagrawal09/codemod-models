import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

test("Python X.509 setters preserve a proven builder receiver; raw RSA signing stays sign", { skip: !CLI }, () => {
  const out = run("../workflow.ts", "fixtures/python-builders", { output: "full" });
  assert.deepEqual(out.coverage.failures.python ?? [], []);
  const signs = out.observations.uses.filter((use: any) => ["sign", "jwt-sign"].includes(use.operation));
  assert.deepEqual(signs.map((use: any) => [use.line, use.api, use.operation, use.protocol, use.family]), [
    [13, "cryptography.x509.CertificateBuilder().sign", "sign", "X.509", "unknown"],
    [21, "cryptography.x509.CertificateSigningRequestBuilder().sign", "sign", "X.509", "unknown"],
    [27, "cryptography.hazmat.primitives.asymmetric.rsa.RSAPrivateNumbers().private_key().sign", "sign", null, "RSA"],
  ]);
  assert.equal(signs[2].algorithmSource.keyOrigin?.line, 25);
  assert.deepEqual(out.report.findings.filter((finding: any) => finding.operation === "sign")
    .map((finding: any) => finding.line), [13, 21, 27]);
});
