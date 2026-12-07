import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

const skip = CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI";
const require = createRequire(import.meta.url);
const { validateFindings } = require("./upstream-6f636d23/validate-findings.cjs");
const helper = "transport/src/configure.rs";
// The fixture has no external dependencies. Let the CLI find the local Rust toolchain even
// though the harness isolates the CLI's HOME.
const scan = (params: Record<string, string> = {}) => run("../workflow.ts", "fixtures/rust-tls", { output: "full", ...params }, {
  RUSTUP_HOME: process.env.RUSTUP_HOME ?? join(homedir(), ".rustup"),
});

test("Rust TLS findings use the method token and receiver crate, with one resolved helper hop", { skip }, () => {
  const out = scan();
  const uses = out.observations.rustUses;
  assert.deepEqual(out.coverage.failures.rust, []);
  assert.deepEqual(validateFindings(out.formats.findings, "findings", { checkRelated: true }), []);
  const method = (line: number) => uses.find((use: any) => use.file === helper && use.line === line && use.method);
  assert.equal(method(7)?.api, "rustls::ServerConfig::with_client_cert_verifier");
  assert.equal(method(8)?.api, "rustls::ServerConfig::with_single_cert");
  assert.equal(method(9)?.api, "tokio_rustls::rustls::ServerConfig::with_no_client_auth");
  assert.equal(method(12)?.api, "ldap3::LdapConnSettings::set_no_tls_verify");
  assert.ok(!method(6) && !method(11) && !method(24) && !method(25));
  const callers = uses.filter((use: any) => use.localCaller && use.operation === "tls-config");
  assert.deepEqual(callers.map(({ file, line, api }: any) => ({ file, line, api })), [
    { file: "src/lib.rs", line: 5, api: "policy" },
    { file: helper, line: 28, api: "trust_policy" },
  ]);
  const report = out.report.findings.find((f: any) => f.file === "src/lib.rs" && f.line === 5);
  assert.equal(report.api, "policy");
  assert.equal(report.reach.status, "entry-point");
  assert.equal(report.reach.function, "boot");
  assert.ok(report.how.some((e: any) => e.file === helper && e.line === 7 && /with_client_cert_verifier/.test(e.what)));
  const sameLine = out.report.findings.filter((f: any) => f.file === helper && f.line === 9);
  assert.deepEqual(sameLine.map((f: any) => f.api).sort(), ["tokio_rustls::rustls::ServerConfig::builder", "tokio_rustls::rustls::ServerConfig::with_no_client_auth"]);
  assert.equal(sameLine.find((f: any) => f.api.endsWith("::with_no_client_auth")).column, 59);
});

test("a Rust caller outside the selector isn't reported", { skip }, () => {
  const out = scan({ rust: JSON.stringify([helper]) });
  assert.ok(out.observations.rustUses.length > 0);
  assert.ok(out.observations.rustUses.every((use: any) => use.file === helper));
});

test("anyhow context preserves an exact fallible OpenSSL builder's success type", { skip }, () => {
  const out = scan({ rust: JSON.stringify([helper]) });
  const uses = out.observations.rustUses.filter((use: any) => use.file === helper && use.inFunction === "policy" && use.method);
  assert.deepEqual(uses.map((use: any) => [use.api, use.operation, use.proposed]), [
    ["openssl::ssl::SslConnectorBuilder::set_cipher_list", "tls-config", "needs_validation"],
    ["openssl::ssl::SslAcceptorBuilder::set_groups_list", "tls-config", "needs_validation"],
    ["openssl::ssl::SslContextBuilder::set_ciphersuites", "tls-config", "out_of_scope"],
  ]);
  assert.ok(!out.observations.rustUses.some((use: any) => use.inFunction === "other"));
});
