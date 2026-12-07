import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { pyModels } from "../src/py-models.ts";
import { auditSource } from "../src/python.ts";
import { CLI, run } from "./harness.ts";

// One real API and one local namesake per registered PyPI library. Scope exclusions still
// have to resolve to their models; asn1crypto supplies inert facts only (no crypto operation).
const cases = [
  ["cryptography", 3, "hazmat.primitives.asymmetric.ed25519.Ed25519PrivateKey.generate().sign", "sign", "EdDSA"],
  ["pyjwt", 3, "encode", "jwt-sign", "RSA"],
  ["google-auth", 3, "auth.crypt.RSASigner.from_string().sign", "sign", "RSA"],
  ["pycryptodome", 3, "PublicKey.RSA.generate", "keygen", "RSA"],
  ["paramiko", 3, "ECDSAKey.generate", "keygen", "ECDSA"],
  ["bcrypt", 3, "hashpw", "other", "symmetric"],
  ["pynacl", 5, "signing.SigningKey().sign", "sign", "EdDSA"],
  ["pyopenssl", 3, "crypto.PKey().generate_key", "keygen", "RSA"],
  ["itsdangerous", 3, "Signer().sign", "other", "symmetric"],
  ["python-jose", 3, "jwt.encode", "jwt-sign", "RSA"],
  ["passlib", 3, "context.CryptContext().hash", "other", "symmetric"],
  ["authlib", 3, "jose.jwt.encode", "jwt-sign", "RSA"],
  ["rsa", 3, "newkeys", "keygen", "RSA"],
  ["pycryptodomex", 3, "PublicKey.RSA.generate", "keygen", "RSA"],
  ["oauthlib", 3, "oauth1.Client().sign", "sign", "RSA"],
  ["ecdsa", 3, "SigningKey.generate", "keygen", "ECDSA"],
  ["asn1crypto", 3, null, null, null],
  ["eth-account", 3, "Account.sign_message", "sign", "ECDSA"],
  ["asyncssh", 3, "generate_private_key", "keygen", "EdDSA"],
  ["jwcrypto", 3, "jwk.JWK.generate", "keygen", "RSA"],
  ["python-gnupg", 3, "GPG().sign", "sign", "unknown"],
  ["oscrypto", 3, "asymmetric.generate_pair", "keygen", "RSA"],
  ["webauthn", 3, "verify_authentication_response", "verify", "unknown"],
  ["eth-keys", 3, "datatypes.PrivateKey().sign_msg", "sign", "ECDSA"],
  ["acme", 3, "crypto_util.make_csr", "sign", "unknown"],
  ["coincurve", 3, "PrivateKey().sign", "sign", "ECDSA"],
  ["pgpy", 5, "PGPKey().sign", "sign", "unknown"],
  ["fido2", 5, "cose.ES256().verify", "verify", "ECDSA"],
  ["signxml", 3, "XMLSigner().sign", "sign", "RSA"],
  ["python3-saml", 3, "saml2.utils.OneLogin_Saml2_Utils.sign_binary", "sign", "RSA"],
  ["sigstore", 5, "sign.Signer().sign_artifact", "sign", "ECDSA"],
  ["ed25519", 3, "SigningKey().sign", "sign", "EdDSA"],
  ["pysaml2", 3, "sigver.pre_signature_part", "sign", "RSA"],
  ["josepy", 3, "jws.JWS.sign", "jwt-sign", "RSA"],
  ["m2crypto", 3, "RSA.gen_key", "keygen", "RSA"],
  ["securesystemslib", 3, "signer.CryptoSigner.generate_ed25519", "keygen", "EdDSA"],
  ["liboqs-python", 3, "Signature().generate_keypair", "keygen", "ML-DSA"],
  ["pqcrypto", 3, "kem.ml_kem_768.keygen", "keygen", "ML-KEM"],
  ["tuf", 5, "api.metadata.Metadata().sign", "sign", "unknown"],
  ["certvalidator", 3, "CertificateValidator().validate_tls", "cert-verify", "unknown"],
  ["tlslite-ng", 3, "utils.keyfactory.generateRSAKey", "keygen", "RSA"],
  ["websocket-client", 3, "create_connection", "tls-config", "unknown"],
  ["djangorestframework-simplejwt", 3, "backends.TokenBackend().encode", "jwt-sign", "RSA"],
  ["requests", 3, "get", "key-import", "unknown"],
  ["httpx", 3, "AsyncClient", "key-import", "unknown"],
  ["urllib3", 3, "PoolManager", "key-import", "unknown"],
  ["aiohttp", 3, "TCPConnector", "tls-config", "unknown"],
  ["ssl", 3, "SSLContext", "tls-config", "unknown"],
  ["google-cloud-kms", 3, "cloud.kms_v1.KeyManagementServiceClient().get_public_key", "key-export", "unknown"],
  ["azure-keyvault-keys", 3, "keyvault.keys.KeyClient().create_rsa_key", "keygen", "RSA"],
  ["boto3", 3, "KmsClient().create_key", "keygen", "RSA"],
  ["aws-encryption-sdk", 3, "internal.crypto.wrapping_keys.WrappingKey", "key-import", "RSA"],
] as const;
const fixture = (name: string) => `check_${name.replaceAll("-", "_")}.py`;
const operations = (uses: Array<{ file: string; api: string; line: number; operation: string; family: string }>, name: string) =>
  uses.filter((use) => use.file === fixture(name)).map(({ line, api, operation, family }) => [line, api, operation, family]);
const positive = ([name, line, api, operation, family]: (typeof cases)[number]) =>
  api === null ? null : [line, `${name}.${api}`, operation, family];

test("each registered PyPI model classifies its API and rejects a local namesake", async (t) => {
  const libraries = pyModels.flatMap((model) => model().security());
  assert.deepEqual(cases.map(([name]) => name), libraries.map(({ library }) => library.name));
  for (const item of cases) await t.test(item[0], () => {
    const [name, line] = item;
    const file = fixture(name);
    const scan = auditSource(file, readFileSync(new URL(`fixtures/python-pypi/${file}`, import.meta.url), "utf8"), libraries);
    const uses = operations(scan.uses, name);
    const expected = positive(item);
    assert.deepEqual(scan.models, [name]);
    assert.ok(!scan.notInApiTable.some((row) => row.line > line), JSON.stringify(scan.notInApiTable));
    assert.ok(!uses.some(([at]) => Number(at) > line), JSON.stringify(uses));
    if (expected) assert.deepEqual(uses.find((row) => row[1] === expected[1]), expected);
    else {
      assert.deepEqual(uses, []);
      assert.deepEqual(scan.notInApiTable, []);
    }
  });
});

test("a stdlib TLS default context does not prove verification or choose an algorithm", () => {
  const libraries = pyModels.flatMap((model) => model().security());
  const source = "from ssl import create_default_context as make\nctx = make()\nctx.check_hostname = False\nctx.verify_mode = 0\n";
  const scan = auditSource("configure.py", source, libraries);
  assert.deepEqual(scan.uses.map(({ line, api, operation, family, protocol }) => [line, api, operation, family, protocol]), [
    [2, "ssl.create_default_context", "tls-config", "unknown", "TLS"],
  ]);
});

test("the Python workflow consumes all registered PyPI models end to end", { skip: !CLI }, () => {
  const out = run("../workflow.ts", "fixtures/python-pypi", { output: "full" });
  assert.deepEqual(out.coverage.failures.python ?? [], []);
  assert.deepEqual(out.coverage.models.used, cases.map(([name]) => name).sort());
  for (const item of cases) {
    const [name, line] = item;
    const uses = operations(out.observations.uses, name);
    const expected = positive(item);
    assert.ok(!uses.some(([at]) => Number(at) > line), `${name}: ${JSON.stringify(uses)}`);
    assert.ok(!out.coverage.models.notInApiTable.some((row: { sample: Array<{ file: string; line: number }> }) =>
      row.sample.some((use) => use.file === fixture(name) && use.line > line)), name);
    const findings = out.report.findings.filter((finding: { file: string }) => finding.file === fixture(name));
    assert.ok(!findings.some((finding: { line: number }) => finding.line > line), name);
    if (expected) {
      assert.deepEqual(uses.find((row) => row[1] === expected[1]), expected, name);
      const resolved = out.observations.uses.find((use: { file: string; api: string; line: number }) =>
        use.file === fixture(name) && use.line === line && use.api === expected[1]);
      if (item[4] === "symmetric") {
        assert.equal(resolved.proposed, "out_of_scope", name);
        assert.deepEqual(findings, [], name);
      }
    } else {
      assert.deepEqual(uses, [], name);
      assert.deepEqual(findings, [], name);
      assert.ok(!out.coverage.models.notInApiTable.some((row: { sample: Array<{ file: string }> }) =>
        row.sample.some((use) => use.file === fixture(name))), name);
    }
  }
});

test("a key returned by an imported wrapper keeps its type and original maker", { skip: !CLI }, () => {
  const out = run("../workflow.ts", "fixtures/python-pypi-wrapper", { output: "full" });
  assert.deepEqual(out.coverage.failures.python ?? [], []);
  const uses = out.observations.uses.filter((use: any) => use.file === "message.py");
  assert.deepEqual(uses.map((use: any) => [use.line, use.operation, use.family, use.key_bits]), [
    [5, "keygen", "EdDSA", 256],
    [6, "sign", "EdDSA", 256],
    [8, "keygen", "ECDSA", 384],
    [9, "key-export", "ECDSA", 384],
  ]);
  assert.equal(uses[0].api, "pynacl.signing.SigningKey.generate");
  assert.equal(uses[0].resolution.via, "wrapper");
  assert.deepEqual(uses[0].resolution.definedAt, { file: "key_factory.py", line: 10 });
  assert.equal(uses[1].api, "pynacl.signing.SigningKey.generate().sign");
  assert.deepEqual(uses[3].algorithmSource.keyOrigin, {
    file: "key_factory.py",
    line: 6,
    api: "cryptography.hazmat.primitives.asymmetric.ec.generate_private_key",
  });
  assert.ok(out.report.findings.some((finding: any) => finding.file === "message.py" && finding.line === 6 && finding.operation === "sign"));
  assert.ok(out.report.findings.some((finding: any) => finding.file === "message.py" && finding.line === 9 && finding.operation === "key-export"));
});
