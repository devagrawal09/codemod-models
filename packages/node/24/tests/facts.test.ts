import assert from "node:assert/strict";
import { test } from "node:test";
import type { CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";
import { node } from "../src/index.ts";

const model = node();
const libraries = model.security();
const byName = new Map(libraries.map((library) => [library.library.name, library]));

function op(library: LibrarySecurity, api: string): CryptoOp {
  const found = library.crypto?.find((fact) => fact.api === api);
  assert.ok(found, `${library.library.name}.${api}`);
  return found;
}

/** Same rule the inventory uses: a pattern matches an API path, not a bare method name. */
function apiMatches(pattern: string, api: string): boolean {
  if (pattern === api) return true;
  if (!pattern.includes("*")) return false;
  const want = pattern.split(".");
  const got = api.split(".");
  return want.length === got.length && want.every((segment, index) => segment === "*" || segment === got[index]);
}

/** A declared-type hit, the way `matchDeclared` picks a method of a modeled class. Null for a local lookalike. */
function declared(typeName: string, method: string): string | null {
  for (const library of libraries) {
    for (const [api, names] of Object.entries(library.types ?? {})) {
      if (!names.includes(typeName)) continue;
      const methodApi = `${api}.${method}`;
      if (library.crypto?.some((fact) => fact.api === methodApi || apiMatches(fact.api, methodApi))) return methodApi;
    }
  }
  return null;
}

test("https.createServer is server key material; http.createServer is not", () => {
  const https = op(model.https(), "createServer");
  assert.equal(https.operation, "tls-config");
  assert.equal(https.function, "key_exchange");
  assert.equal(https.protocol, "TLS");
  assert.deepEqual(https.key, { arg: 0, option: "key" });
  assert.deepEqual(https.algorithm, [{ fromKey: true }]);
  assert.equal(model.http().crypto, undefined);
  assert.ok(model.http().inert?.includes("createServer"));
  assert.equal(apiMatches("createServer", "app.createServer"), false);
});

test("tls.createServer and createSecureContext carry key, cert or pfx", () => {
  for (const api of ["createServer", "createSecureContext"]) {
    const fact = op(model.tls(), api);
    assert.equal(fact.operation, "tls-config");
    assert.deepEqual(fact.key, { arg: 0, option: "key" });
    assert.equal(apiMatches(api, `local.${api}`), false);
  }
  assert.equal(model.tls().crypto?.some((fact) => fact.api === "connect"), false);
});

test("http2.createSecureServer is key material; http2.createServer is cleartext", () => {
  const fact = op(model.http2(), "createSecureServer");
  assert.equal(fact.operation, "tls-config");
  assert.deepEqual(fact.algorithm, [{ fromKey: true }]);
  assert.equal(model.http2().crypto?.some((item) => item.api === "createServer"), false);
  assert.ok(model.http2().inert?.includes("createServer"));
  assert.equal(apiMatches("createSecureServer", "createServer"), false);
});

test("KeyObject#export is a typed key export; a local export() is not", () => {
  const fact = op(model.crypto(), "KeyObject().export");
  assert.equal(fact.operation, "key-export");
  assert.equal(fact.function, "other");
  assert.deepEqual(fact.algorithm, [{ fromKey: true }]);
  assert.deepEqual(model.crypto().types?.["KeyObject()"], ["KeyObject"]);
  assert.equal(declared("KeyObject", "export"), "KeyObject().export");
  assert.equal(declared("ExternalSigningKey", "export"), null);
  assert.equal(apiMatches("KeyObject().export", "export"), false);
  assert.equal(apiMatches("KeyObject().export", "keystore.export"), false);
});

test("createPublicKey().export follows the imported key; the import itself is not an export", () => {
  const fact = op(model.crypto(), "createPublicKey().export");
  assert.equal(fact.operation, "key-export");
  assert.deepEqual(fact.algorithm, [{ fromMaker: true }]);
  assert.equal(op(model.crypto(), "createPublicKey").operation, "key-import");
  assert.equal(model.crypto().inert?.includes("createPublicKey().export"), false);
  assert.equal(apiMatches("createPublicKey().export", "createPublicKey"), false);
  assert.equal(apiMatches("createPublicKey().export", "export"), false);
});

test("createPrivateKey().export follows the imported key; a local export() is not", () => {
  const fact = op(model.crypto(), "createPrivateKey().export");
  assert.equal(fact.operation, "key-export");
  assert.deepEqual(fact.algorithm, [{ fromMaker: true }]);
  assert.equal(apiMatches("createPrivateKey().export", "createPrivateKey().sign"), false);
  assert.equal(declared("PrivateKey", "export"), null);
});

test("KeyObject.from().export follows the converted key; KeyObject.from stays an import", () => {
  const fact = op(model.crypto(), "KeyObject.from().export");
  assert.equal(fact.operation, "key-export");
  assert.deepEqual(fact.algorithm, [{ fromMaker: true }]);
  assert.equal(op(model.crypto(), "KeyObject.from").operation, "key-import");
  assert.equal(apiMatches("KeyObject.from().export", "KeyObject.from"), false);
  assert.equal(apiMatches("KeyObject.from().export", "from().export"), false);
});

test("TLSSocket certificate reads require a TLSSocket; a user getCertificate() is not one", () => {
  assert.deepEqual(model.tls().types?.["TLSSocket()"], ["TLSSocket"]);
  for (const method of ["getCertificate", "getPeerCertificate", "getPeerX509Certificate", "getX509Certificate"]) {
    const fact = op(model.tls(), `TLSSocket().${method}`);
    assert.equal(fact.operation, "cert-parse");
    assert.equal(fact.protocol, "X.509");
    assert.equal(declared("TLSSocket", method), `TLSSocket().${method}`);
    assert.equal(declared("Socket", method), null);
    assert.equal(apiMatches(`TLSSocket().${method}`, method), false);
  }
});

test("X509Certificate.publicKey is the cert's key; a local publicKey is not", () => {
  const fact = op(model.crypto(), "X509Certificate().publicKey");
  assert.equal(fact.operation, "key-export");
  assert.deepEqual(fact.algorithm, [{ fromKey: true }]);
  assert.deepEqual(model.crypto().types?.["X509Certificate()"], ["X509Certificate"]);
  assert.equal(declared("X509Certificate", "publicKey"), "X509Certificate().publicKey");
  assert.equal(declared("Cert", "publicKey"), null);
  assert.equal(apiMatches("X509Certificate().publicKey", "publicKey"), false);
});

test("X509Certificate.publicKey.export follows the cert key; a local export() is not", () => {
  const fact = op(model.crypto(), "X509Certificate().publicKey.export");
  assert.equal(fact.operation, "key-export");
  assert.deepEqual(fact.algorithm, [{ fromMaker: true }]);
  assert.equal(apiMatches("X509Certificate().publicKey.export", "publicKey.export"), false);
  assert.equal(declared("Certificate", "export"), null);
});

test("X509Certificate.verify is cert-verify on that class; a user verify() is not", () => {
  const fact = op(model.crypto(), "X509Certificate().verify");
  assert.equal(fact.operation, "cert-verify");
  assert.equal(fact.function, "signature");
  assert.equal(fact.protocol, "X.509");
  assert.deepEqual(fact.key, 0);
  assert.equal(declared("X509Certificate", "verify"), "X509Certificate().verify");
  assert.equal(declared("Verifier", "verify"), null);
  assert.equal(apiMatches("X509Certificate().verify", "verify"), false);
});

test("X509Certificate.checkPrivateKey uses the private key argument; a local method is not", () => {
  const fact = op(model.crypto(), "X509Certificate().checkPrivateKey");
  assert.equal(fact.operation, "cert-verify");
  assert.deepEqual(fact.key, 0);
  assert.deepEqual(fact.algorithm, [{ fromKey: true }]);
  assert.equal(declared("X509Certificate", "checkPrivateKey"), "X509Certificate().checkPrivateKey");
  assert.equal(declared("KeyStore", "checkPrivateKey"), null);
  assert.equal(apiMatches("X509Certificate().checkPrivateKey", "checkPrivateKey"), false);
});

test("https and http2 keep the outbound facts that used to sit on node:http", () => {
  assert.deepEqual(model.https().library.modules, ["node:https", "https"]);
  assert.deepEqual(model.http2().library.modules, ["node:http2", "http2"]);
  assert.equal(model.http().library.modules.includes("node:https"), false);
  assert.equal(model.https().sinks?.some((sink) => sink.api === "request"), true);
  assert.equal(model.https().switches?.some((item) => item.api === "Agent"), true);
  assert.equal(model.http().switches, undefined);
  assert.equal(model.http2().sinks?.[0]?.api, "connect");
  assert.equal(byName.get("node:https")?.library.name, "node:https");
});
