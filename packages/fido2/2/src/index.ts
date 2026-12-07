import type { Arg, Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string): Arg => ({ arg, option });
const rsa = (algorithm: string): Asset => ({ family: "RSA", algorithm, key_bits: null, function: "signature" });
const ec = (parameters: string, bits: number): Asset => ({ family: "ECDSA", algorithm: `ECDSA ${parameters}`, parameters, key_bits: bits, function: "signature" });
const mldsa = (n: string): Asset => ({ family: "ML-DSA", algorithm: `ML-DSA-${n}`, parameters: `ML-DSA-${n}`, key_bits: null, function: "signature" });

/**
 * COSE classes `CoseKey.supported_algorithms` offers, plus RS1 (`cose.py:123-137,340`).
 * ML-DSA-44/65/87 are included only when cryptography exports them (`cose.py:134-135`).
 */
export const FIDO2_ALGS: AssetTable = {
  ES256: ec("P-256", 256),
  EdDSA: { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature" },
  ES384: ec("P-384", 384),
  ES512: ec("P-521", 521),
  PS256: rsa("RSASSA-PSS with SHA-256"),
  RS256: rsa("RSASSA-PKCS1-v1_5 with SHA-256"),
  ES256K: ec("secp256k1", 256),
  RS1: rsa("RSASSA-PKCS1-v1_5 with SHA-1"),
  Ed25519: { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature" },
  Ed448: { family: "EdDSA", algorithm: "Ed448", parameters: "Ed448", key_bits: 448, function: "signature" },
  MLDSA44: mldsa("44"),
  MLDSA65: mldsa("65"),
  MLDSA87: mldsa("87"),
};

const ES256 = FIDO2_ALGS["ES256"] as Asset;
const P256 = ES256;
const OFFERED = "Fido2Server offers CoseKey.supported_algorithms(): ES256 first, then EdDSA, ES384, ES512, PS256, RS256, ES256K, and ML-DSA-44/65/87 when cryptography has them (cose.py:123-137, server.py:149-154). There is no algorithm argument";

const SECURITY: LibrarySecurity = {
  library: { name: "fido2", ecosystem: "pypi", modules: ["fido2"], modeledFor: "2.x" },
  types: { "server.Fido2Server()": ["Fido2Server"], "cose.CoseKey()": ["CoseKey"], "cose.ES256()": ["ES256"] },
  crypto: [
    {
      api: "server.Fido2Server",
      operation: "other",
      function: "signature",
      protocol: "WebAuthn",
      algorithm: [{ fixed: ES256 }],
      note: OFFERED,
    },
    {
      api: "server.Fido2Server().register_begin",
      operation: "other",
      function: "signature",
      protocol: "WebAuthn",
      algorithm: [{ fromMaker: true }, { fixed: ES256 }],
      note: OFFERED,
    },
    {
      api: "server.Fido2Server().authenticate_complete",
      operation: "verify",
      function: "signature",
      protocol: "WebAuthn",
      algorithm: [{ fromKey: true }],
      note: "the credential's COSE key decides, including ML-DSA when the key is one (server.py:371)",
    },
    {
      api: "cose.CoseKey.parse",
      operation: "key-import",
      function: "signature",
      protocol: "WebAuthn",
      algorithm: [{ fromKey: true }],
      note: "alg is required in the COSE map; there is no default (cose.py:115-120)",
    },
    ...["ES256", "ES384", "ES512", "ES256K", "EdDSA", "RS256", "PS256", "RS1"].map((name): CryptoOp => ({
      api: `cose.${name}().verify`,
      operation: "verify",
      function: "signature",
      protocol: "WebAuthn",
      algorithm: [{ fixed: FIDO2_ALGS[name] as Asset }],
      note: `${name} verifies as that one algorithm (cose.py)`,
    })),
    {
      api: "ctap2.pin.PinProtocolV1().encapsulate",
      operation: "key-agreement",
      function: "key_exchange",
      algorithm: [{ fixed: { family: "ECDH", algorithm: "ECDH P-256", parameters: "P-256", key_bits: 256, function: "key_exchange" } }],
      note: "ephemeral P-256 ECDH (pin.py:113). No curve argument",
    },
    {
      api: "ctap1.SignatureData().verify",
      operation: "verify",
      function: "signature",
      protocol: "U2F",
      algorithm: [{ fixed: P256 }],
      note: "CTAP1 / U2F is ES256 (ctap1.py:171)",
    },
  ],
  guards: [
    { api: "server.Fido2Server().authenticate_complete", as: "check", proves: "authentication", note: "raises ValueError on a bad signature (server.py:372)" },
    { api: "cose.ES256().verify", as: "check", proves: "authentication", note: "raises InvalidSignature" },
  ],
  inert: ["cose", "server", "webauthn", "client", "ctap1", "ctap2", "attestation", "utils", "hid"],
};

/**
 * fido2 2 (`import fido2`). `Fido2Server` offers `CoseKey.supported_algorithms()`, **ES256** (P-256)
 * first. ML-DSA-44/65/87 are in that list when cryptography exports them. `CoseKey.parse` requires
 * an alg. `PinProtocolV1.encapsulate` is P-256 ECDH. No caller-chosen default curve.
 */
export function fido2() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default fido2;
