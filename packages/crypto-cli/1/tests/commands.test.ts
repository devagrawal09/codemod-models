import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

test("command lines of crypto tools are records with what the line fixes", { skip: CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI" }, () => {
  const output = run("probe.ts", "fixtures/repo");
  assert.deepEqual(output.failures, []);
  assert.deepEqual(output.lines, [
    ".github/workflows/release.yml:5 uses: actions/attest-build-provenance sign needs_validation unknown/null/null",
    ".github/workflows/release.yml:6 cosign sign-blob sign needs_validation unknown/null/null",
    "scripts/certs.sh:2 openssl genrsa keygen confirmable RSA/RSA key pair/4096",
    "scripts/certs.sh:3 openssl req (key file generated in this script) sign confirmable RSA/RSA/4096",
    "scripts/certs.sh:4 openssl ecparam keygen confirmable ECDSA/EC key pair P-256/256",
    "scripts/certs.sh:5 ssh-keygen -t ed25519 keygen confirmable EdDSA/Ed25519/256",
    "scripts/certs.sh:6 openssl dgst sign needs_validation unknown/null/null",
  ]);
});
