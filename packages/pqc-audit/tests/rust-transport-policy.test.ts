import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

test("Rust TLS models follow proven config receivers and exact local wrappers", {
  skip: CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI",
}, () => {
  const { observations, coverage } = run("../workflow.ts", "fixtures/rust-transport-policy", { output: "full" });
  assert.deepEqual(coverage.failures.rust, []);
  const uses = observations.rustUses as {
    api: string; line: number; operation: string; family: string; algorithm: string | null; proposed: string;
    localCaller?: { sinks: { api: string }[] };
  }[];
  assert.deepEqual(uses.map((use) => [use.line, use.api, use.operation]).sort((a, b) =>
    Number(a[0]) - Number(b[0]) || String(a[1]).localeCompare(String(b[1]))), [
    [5, "rustls::pki_types::CertificateDer::pem_slice_iter", "cert-parse"],
    [9, "unpack_chain", "cert-parse"],
    [10, "rustls::pki_types::PrivateKeyDer::from_pem_slice", "key-import"],
    [14, "tonic::transport::ClientTlsConfig::with_webpki_roots", "tls-config"],
    [22, "tls_roots", "tls-config"],
    [22, "tonic::transport::ClientTlsConfig::ca_certificate", "tls-config"],
    [23, "tonic::transport::Endpoint::tls_config", "tls-config"],
    [27, "quinn::crypto::rustls::QuicServerConfig::try_from", "tls-config"],
    [28, "quinn::ServerConfig::with_crypto", "tls-config"],
    [32, "adapt_quic", "tls-config"],
    [38, "wtransport::config::ClientConfigBuilder::with_native_certs", "tls-config"],
  ]);
  assert.ok(uses.every(({ family, algorithm, proposed }) =>
    family === "unknown" && algorithm === null && proposed === "needs_validation"));
  const adapted = uses.find(({ api }) => api === "adapt_quic");
  assert.deepEqual(adapted?.localCaller?.sinks.map(({ api }) => api).sort(), [
    "quinn::ServerConfig::with_crypto",
    "quinn::crypto::rustls::QuicServerConfig::try_from",
  ]);
});
