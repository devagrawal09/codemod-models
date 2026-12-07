import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";
import { classifyProcessArgv, isPythonProcessLauncher, scanCommands } from "../src/index.ts";

test("direct process argv preserves token boundaries and does not disclose operand values", () => {
  const cases = [
    ["ssh-keygen", "-t", "ed25519", "-f", null, "-N", "-b 4096"],
    ["/usr/bin/openssl", "genpkey", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:3072", "-out", null],
  ];
  assert.deepEqual(cases.flatMap(classifyProcessArgv).map(({ api, operation, algorithm, key_bits }) => [api, operation, algorithm, key_bits]), [
    ["ssh-keygen", "keygen", "Ed25519", 256],
    ["openssl genpkey", "keygen", "RSA", 3072],
  ]);
  for (const argv of [
    ["echo", "ssh-keygen", "-t", "ed25519"],
    ["ssh-keygen", "-l", "-f", null],
    ["ssh-keygen", "-f", "-t", "ed25519"],
    ["ssh-keygen", "-t", "ed25519", null],
    ["ssh-keygen", "-t", null],
    ["ssh-keygen", "-t", "rsa", "-b", "0"],
    ["openssl", "genpkey", "-genparam", "-algorithm", "ec"],
    ["openssl", "genpkey", "-pass", "-algorithm", "RSA"],
    ["openssl", "genpkey", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:4096 -out file"],
    ["openssl", "genpkey", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:unknown"],
  ]) assert.deepEqual(classifyProcessArgv(argv), [], JSON.stringify(argv));
  assert.equal(isPythonProcessLauncher("subprocess.run"), true);
  assert.equal(isPythonProcessLauncher("my_subprocess.run"), false);
  assert.equal(isPythonProcessLauncher("subprocess.Custom.Popen"), false);
});

test("recognizes OpenSSL and ssh-keygen operation selectors rather than key/path flags", () => {
  const observed = scanCommands("audit.sh", [
    "openssl ecparam -name prime256v1",
    "openssl genpkey -genparam -algorithm EC -pkeyopt ec_paramgen_curve:prime256v1",
    "openssl dhparam -check -in supplied.pem",
    "openssl req -in request.csr -text",
    "openssl req -in request.csr -verify",
    "openssl x509 -req -in request.csr -key signing-key",
    "openssl ts -reply -queryfile query.tsq",
    "openssl ts -reply -in old.tsr -text",
    "openssl ca -status 1",
    "ssh-keygen -p -f id_ed25519",
    "ssh-keygen -Y sign -f id_ed25519 -n example",
    "ssh-keygen -Y verify -f allowed_signers -n example -s example.sig",
    "ssh-keygen -t ecdsa -b 521",
    "ssh-keygen -t ecdsa -b 512",
  ].join("\n"));
  assert.deepEqual(observed.map(({ line, operation, key_bits }) => [line, operation, key_bits]), [
    [5, "verify", null], [6, "sign", null], [7, "sign", null],
    [11, "sign", null], [12, "verify", null], [13, "keygen", 521], [14, "keygen", null],
  ]);
});

test("other signers and provenance tools match their own flags and complete command names", () => {
  const observed = scanCommands("audit.yml", [
    "minisign -Sm release.zip",
    "minisign sign release.zip",
    "rsign -S",
    "rsign verify release.zip",
    "cosign verify-attestation example",
    "cosign verify-blob-attestation example",
    "gpg --verify-options show-notations",
    "gpg --import-ownertrust trust.txt",
    "gpg --generate-key",
    "signtool timestamp release.exe",
    "signtool verify release.exe",
    "jarsigner -verbose -keystore keystore release.jar alias",
    "codesign --display -v app",
    "codesign --sign - app",
    "apksigner version",
    "git config gpg.x509.program gitsign",
    "gitsign --verify",
    "security import malformed.certificate",
    "security import release.cer",
    "npm publish --provenance-file bundle.json",
    "npm publish --provenance=false",
    "npm publish --provenance=true",
    "gh attestation verify npm.tgz",
    "gh attestation sign npm.tgz",
    "uses: slsa-framework/slsa-github-generator/actions/generator/generic/create-base64-subjects-from-file@v2.1.0",
    "uses: slsa-framework/slsa-github-generator/.github/workflows/generator_generic_slsa3.yml@v2.1.0",
  ].join("\n"));
  assert.deepEqual(observed.map(({ line, tool, api, operation }) => [line, tool, api, operation]), [
    [1, "minisign", "minisign sign", "sign"],
    [4, "rsign", "rsign verify", "verify"],
    [5, "cosign", "cosign verify-attestation", "verify"],
    [9, "gpg", "gpg --generate-key", "keygen"],
    [11, "signtool", "signtool", "verify"],
    [12, "jarsigner", "jarsigner", "sign"],
    [17, "gitsign", "gitsign", "verify"],
    [19, "security", "security import", "cert-import"],
    [22, "npm", "npm publish --provenance", "sign"],
    [23, "gh", "gh attestation", "verify"],
    [26, "github-action", "uses: slsa-framework/slsa-github-generator/.github/workflows/generator_generic_slsa3.yml", "sign"],
  ]);
});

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
