import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

test("only rustls-pki-types CertificateDer decodes PEM certificates", { skip: CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI" }, () => {
  const output = run("probe.ts", "fixtures/app");
  assert.deepEqual(output.failures, []);
  assert.deepEqual(output.lines.filter((line: string) => !line.includes(" import ") && !line.includes(" lookalike ")), [
    "src/lib.rs:8 rustls_pki_types::CertificateDer::pem_slice_iter cert-parse needs_validation unknown/null/null",
    "src/lib.rs:9 rustls_pki_types::CertificateDer::pem_reader_iter cert-parse needs_validation unknown/null/null",
  ]);
});
