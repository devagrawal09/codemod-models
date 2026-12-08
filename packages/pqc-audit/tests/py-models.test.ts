import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { pyModels } from "../src/py-models.ts";

test("pyModels covers the PyPI crypto tiers, auth, TLS clients, KMS SDKs and the platform", () => {
  const tiers = JSON.parse(readFileSync(new URL("../../../docs/security-models/data/tiers.json", import.meta.url), "utf8"));
  const libraries = pyModels.flatMap((model) => model().security());
  const names = libraries.filter(({ library }) => library.ecosystem === "pypi").map(({ library }) => library.name);
  const tier1 = tiers.ecosystems.pypi.crypto.tier1 as string[];
  const tls = tiers.ecosystems.pypi["tls-config"].modeled as string[];
  const kms = tiers.ecosystems.pypi.kms.modeled as string[];
  assert.deepEqual(names.slice(0, tier1.length), tier1);
  assert.deepEqual(names.slice(tier1.length), ["passlib", "authlib", "rsa", "pycryptodomex", "oauthlib", "ecdsa", "asn1crypto", "eth-account", "asyncssh", "jwcrypto", "python-gnupg", "oscrypto", "webauthn", "eth-keys", "acme", "coincurve", "pgpy", "fido2", "signxml", "python3-saml", "sigstore", "ed25519", "pysaml2", "josepy", "m2crypto", "securesystemslib", "liboqs-python", "pqcrypto", "tuf", "certvalidator", "tlslite-ng", "websocket-client", "djangorestframework-simplejwt", ...tls, ...kms]);
  assert.deepEqual(tiers.ecosystems.pypi.crypto.modeled, tier1);
  for (const name of tiers.ecosystems.pypi.auth.modeled) assert.ok(names.includes(name), name);
  assert.deepEqual(new Set(names).size, names.length);
  assert.deepEqual(libraries.filter(({ library }) => library.ecosystem !== "pypi").map(({ library }) => [library.ecosystem, library.name]), [["platform", "ssl"]]);
});
