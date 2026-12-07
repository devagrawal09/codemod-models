import type { Arg, Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const kw = (option: string): Arg => ({ arg: -1, option });
const rsa = (algorithm: string): Asset => ({ family: "RSA", algorithm, key_bits: null, function: "signature" });
const ec = (parameters: string, bits: number): Asset => ({ family: "ECDSA", algorithm: `ECDSA ${parameters}`, parameters, key_bits: bits, function: "signature" });
const mldsa = (n: string): Asset => ({ family: "ML-DSA", algorithm: `ML-DSA-${n}`, parameters: `ML-DSA-${n}`, key_bits: null, function: "signature" });

/**
 * `COSEAlgorithmIdentifier` names (`helpers/cose.py:26-38`). ML-DSA-44/65/87 are post-quantum
 * and are not in `default_supported_pub_key_algs`.
 */
export const WEBAUTHN_ALGS: AssetTable = {
  ECDSA_SHA_256: ec("P-256", 256),
  EDDSA: { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature" },
  ECDSA_SHA_512: ec("P-521", 521),
  RSASSA_PSS_SHA_256: rsa("RSASSA-PSS with SHA-256"),
  RSASSA_PSS_SHA_384: rsa("RSASSA-PSS with SHA-384"),
  RSASSA_PSS_SHA_512: rsa("RSASSA-PSS with SHA-512"),
  RSASSA_PKCS1_v1_5_SHA_256: rsa("RSASSA-PKCS1-v1_5 with SHA-256"),
  RSASSA_PKCS1_v1_5_SHA_384: rsa("RSASSA-PKCS1-v1_5 with SHA-384"),
  RSASSA_PKCS1_v1_5_SHA_512: rsa("RSASSA-PKCS1-v1_5 with SHA-512"),
  RSASSA_PKCS1_v1_5_SHA_1: rsa("RSASSA-PKCS1-v1_5 with SHA-1"),
  ML_DSA_44: mldsa("44"),
  ML_DSA_65: mldsa("65"),
  ML_DSA_87: mldsa("87"),
};

const EDDSA = WEBAUTHN_ALGS["EDDSA"] as Asset;
const DEFAULT_NOTE = "supported_pub_key_algs defaults to EdDSA, ES256 (P-256) and RS256. ML-DSA-44/65/87 are not in that list (generate_registration_options.py:27-31,91)";

const reg = (api: string): CryptoOp => ({
  api,
  operation: "other",
  function: "signature",
  protocol: "WebAuthn",
  algorithm: [
    { from: kw("supported_pub_key_algs"), names: WEBAUTHN_ALGS, list: true },
    { absent: [kw("supported_pub_key_algs")], default: EDDSA, note: DEFAULT_NOTE },
  ],
  note: "offers algorithms to the authenticator; EdDSA is first in the default list",
});

const verifyAuth = (api: string): CryptoOp => ({
  api,
  operation: "verify",
  function: "signature",
  protocol: "WebAuthn",
  algorithm: [{ fromKey: true }],
  key: kw("credential_public_key"),
  note: "the stored credential's alg decides, including ML-DSA when the key is one (verify_authentication_response.py)",
});

const SECURITY: LibrarySecurity = {
  library: { name: "webauthn", ecosystem: "pypi", modules: ["webauthn"], modeledFor: "3.x" },
  crypto: [
    reg("generate_registration_options"),
    reg("registration.generate_registration_options.generate_registration_options"),
    verifyAuth("verify_authentication_response"),
    verifyAuth("authentication.verify_authentication_response.verify_authentication_response"),
    {
      api: "verify_registration_response",
      operation: "verify",
      function: "signature",
      protocol: "WebAuthn",
      algorithm: [
        { from: kw("supported_pub_key_algs"), names: WEBAUTHN_ALGS, list: true },
        { fromKey: true },
        { absent: [kw("supported_pub_key_algs")], default: EDDSA, note: DEFAULT_NOTE },
      ],
      note: "attestation verify. supported_pub_key_algs defaults to the same three; ML-DSA must be passed to be accepted",
    },
    {
      api: "registration.verify_registration_response.verify_registration_response",
      operation: "verify",
      function: "signature",
      protocol: "WebAuthn",
      algorithm: [
        { from: kw("supported_pub_key_algs"), names: WEBAUTHN_ALGS, list: true },
        { fromKey: true },
        { absent: [kw("supported_pub_key_algs")], default: EDDSA, note: DEFAULT_NOTE },
      ],
    },
    {
      api: "helpers.verify_signature.verify_signature",
      operation: "verify",
      function: "signature",
      protocol: "WebAuthn",
      algorithm: [{ from: kw("signature_alg"), names: WEBAUTHN_ALGS }],
      key: kw("public_key"),
      note: "signature_alg is required. ML-DSA verify ignores the hash (verify_signature.py:61-62)",
    },
    {
      api: "helpers.decode_credential_public_key.decode_credential_public_key",
      operation: "key-import",
      function: "signature",
      protocol: "WebAuthn",
      algorithm: [{ fromKey: true }],
      note: "a COSE key. A leading 0x04 is uncompressed P-256. ML-DSA kty is accepted (decode_credential_public_key.py)",
    },
  ],
  guards: [
    { api: "verify_authentication_response", as: "check", proves: "authentication", note: "raises InvalidAuthenticationResponse" },
    { api: "authentication.verify_authentication_response.verify_authentication_response", as: "check", proves: "authentication" },
    { api: "verify_registration_response", as: "check", proves: "authentication", note: "raises InvalidRegistrationResponse" },
    { api: "helpers.verify_signature.verify_signature", as: "check", proves: "authentication", note: "raises InvalidSignature" },
  ],
  inert: ["helpers", "registration", "authentication"],
};

/**
 * webauthn 3 (py_webauthn, `import webauthn`). `generate_registration_options()` offers **EdDSA**,
 * **ES256** (P-256) and **RS256** unless `supported_pub_key_algs` is passed. ML-DSA-44/65/87 can
 * verify a credential but are not in that default list. No key generation.
 */
export function webauthn() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default webauthn;
