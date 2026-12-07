import type { Arg, Asset, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string): Arg => ({ arg, option });
const RSA_SHA1: Asset = { family: "RSA", algorithm: "RSASSA-PKCS1-v1_5 with SHA-1", key_bits: null, function: "signature" };
const P256: Asset = { family: "ECDSA", algorithm: "ECDSA P-256", parameters: "P-256", key_bits: 256, function: "signature" };

const SECURITY: LibrarySecurity = {
  library: { name: "tlslite-ng", ecosystem: "pypi", modules: ["tlslite"], modeledFor: "0.8.x" },
  types: { "tlsconnection.TLSConnection()": ["TLSConnection"], "utils.rsakey.RSAKey()": ["RSAKey"], "handshakesettings.HandshakeSettings()": ["HandshakeSettings"] },
  crypto: [
    {
      api: "utils.keyfactory.generateRSAKey",
      operation: "keygen",
      function: "other",
      algorithm: [{ fixed: { family: "RSA", algorithm: "RSA", key_bits: null, function: "other" } }],
      keySize: p(0, "bits"),
      note: "bits is required; the OpenSSL path uses exponent 65537 (openssl_rsakey.py:120)",
    },
    {
      api: "utils.rsakey.RSAKey().hashAndSign",
      operation: "sign",
      function: "signature",
      algorithm: [{ absent: [p(2, "hAlg")], default: RSA_SHA1, note: "hAlg defaults to sha1; rsaScheme defaults to PKCS1; sLen defaults to 0 (rsakey.py:67)" }],
    },
    {
      api: "utils.rsakey.RSAKey().hashAndVerify",
      operation: "verify",
      function: "signature",
      algorithm: [{ absent: [p(3, "hAlg")], default: RSA_SHA1, note: "hAlg defaults to sha1 (rsakey.py:98)" }],
    },
    {
      api: "handshakesettings.HandshakeSettings",
      operation: "tls-config",
      algorithm: [{ fixed: P256 }],
      note: "defaultCurve is secp256r1 (handshakesettings.py:417). minVersion is TLS 1.0. Ciphers include 3DES and CBC. Key exchange includes static RSA and anonymous. rsaSigHashes includes SHA-1. Hybrid ML-KEM groups (x25519mlkem768, secp256r1mlkem768, secp384r1mlkem1024) are offered when kyber_py is installed (handshakesettings.py:41-43,414,461)",
    },
    {
      api: "tlsconnection.TLSConnection().handshakeClientCert",
      operation: "tls-config",
      algorithm: [{ fromMaker: true }, { fixed: P256 }],
      note: "uses HandshakeSettings, which default to TLS 1.0 and secp256r1. No checker means the server certificate is not validated (tlsconnection.py:316-319)",
    },
  ],
  switches: [
    { api: "tlsconnection.TLSConnection().handshakeClientCert", arg: p(4, "checker"), concern: "tls-verify", unsafe: "absent", note: "checker defaults to None: no server certificate validation (tlsconnection.py:309,316-319)" },
  ],
  guards: [
    { api: "utils.rsakey.RSAKey().hashAndVerify", as: "check", proves: "authentication", note: "returns False on a bad signature" },
  ],
  inert: ["tlsconnection", "handshakesettings", "constants", "utils", "checker"],
};

/**
 * tlslite-ng 0.8 (`import tlslite`). `HandshakeSettings` allows **TLS 1.0**, offers **secp256r1** as
 * `defaultCurve`, and includes 3DES, CBC, static RSA and SHA-1 signatures. Hybrid ML-KEM groups are
 * on when kyber_py is installed. `handshakeClientCert` does not validate the server certificate
 * unless a checker is passed. `hashAndSign` defaults to SHA-1. No post-quantum signature.
 */
export function tlsliteNg() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default tlsliteNg;
