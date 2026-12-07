import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

type Finding = {
  fingerprint: string;
  file: string;
  line: number;
  api: string;
  operation: string;
  related: string[];
  wrapper: { role: string } | null;
};

test("report preserves each call's operation, including distinct calls on one line", {
  skip: CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI",
}, () => {
  const output = run("../workflow.ts", "fixtures/operation-labels", { output: "full" });
  for (const errors of Object.values(output.coverage.failures)) assert.deepEqual(errors, []);
  const findings = output.report.findings as Finding[];
  const inFile = (file: string) => findings.filter((finding) => finding.file === file);
  const labels = (rows: Finding[]) => rows.map(({ api, operation }) => [api, operation]).sort();
  assert.deepEqual(labels(inFile("operations.rs")), [
    ["lettre::AsyncSmtpTransport::relay", "tls-config"],
    ["lettre::transport::smtp::SmtpTransport::starttls_relay", "tls-config"],
    ["opaque_ke::ClientLogin::start", "key-agreement"],
    ["opaque_ke::ServerRegistration::deserialize", "key-import"],
    ["russh::keys::encode_pkcs8_pem", "key-export"],
    ["wasefire::crypto::ecdsa::Private::import", "key-import"],
  ]);
  assert.deepEqual(labels(inFile("certificate.py")), [
    ["cryptography.x509.load_pem_x509_certificate().public_key", "key-export"],
    ["cryptography.x509.load_pem_x509_certificate", "cert-parse"],
  ]);
  const expected = [
    ["jose.calculateJwkThumbprint", "other"],
    ["jose.jwtVerify", "jwt-verify"],
  ];
  const js = inFile("binding.js");
  const direct = js.filter((finding) => finding.wrapper?.role !== "call-site");
  const wrapped = js.filter((finding) => finding.wrapper?.role === "call-site");
  assert.deepEqual(labels(direct), expected);
  assert.deepEqual(labels(wrapped), expected);
  for (const [a, b] of [direct, wrapped]) {
    assert.equal(a!.line, b!.line);
    assert.notEqual(a!.fingerprint, b!.fingerprint);
  }
  for (const call of wrapped) assert.deepEqual(call.related, [direct.find((sink) => sink.api === call.api)!.fingerprint]);
});
