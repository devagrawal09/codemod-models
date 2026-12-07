import type { Arg, Asset, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string): Arg => ({ arg, option });
const RS256: Asset = { family: "RSA", algorithm: "RSASSA-PKCS1-v1_5 with SHA-256", key_bits: null, function: "signature" };

const SECURITY: LibrarySecurity = {
  library: { name: "acme", ecosystem: "pypi", modules: ["acme"], modeledFor: "5.x" },
  types: { "client.ClientNetwork()": ["ClientNetwork"], "challenges.DNS()": ["DNS"] },
  crypto: [
    {
      api: "client.ClientNetwork",
      operation: "other",
      function: "signature",
      protocol: "JWS",
      algorithm: [
        { from: p(2, "alg"), names: { RS256, RS384: { family: "RSA", algorithm: "RSASSA-PKCS1-v1_5 with SHA-384", key_bits: null, function: "signature" }, RS512: { family: "RSA", algorithm: "RSASSA-PKCS1-v1_5 with SHA-512", key_bits: null, function: "signature" }, ES256: { family: "ECDSA", algorithm: "ECDSA P-256", parameters: "P-256", key_bits: 256, function: "signature" }, ES384: { family: "ECDSA", algorithm: "ECDSA P-384", parameters: "P-384", key_bits: 384, function: "signature" }, ES512: { family: "ECDSA", algorithm: "ECDSA P-521", parameters: "P-521", key_bits: 521, function: "signature" } } },
        { absent: [p(2, "alg")], default: RS256, note: "alg defaults to josepy RS256 (client.py:614)" },
      ],
      note: "the account key signs every POST. No key generation in this package",
    },
    {
      api: "client.ClientNetwork().post",
      operation: "jwt-sign",
      function: "signature",
      protocol: "JWS",
      algorithm: [{ fromMaker: true }, { absent: [p(2, "alg")], default: RS256, note: "ClientNetwork alg defaults to RS256 (client.py:614,637)" }],
      key: p(0, "key"),
    },
    {
      api: "challenges.DNS().gen_validation",
      operation: "jwt-sign",
      function: "signature",
      protocol: "JWS",
      algorithm: [
        { from: p(1, "alg"), names: { RS256 } },
        { absent: [p(1, "alg")], default: RS256, note: "alg defaults to RS256 (challenges.py:406)" },
      ],
      key: p(0, "account_key"),
    },
    {
      api: "jws.JWS.sign",
      operation: "jwt-sign",
      function: "signature",
      protocol: "JWS",
      algorithm: [{ from: p(2, "alg"), names: { RS256 } }],
      key: p(1, "key"),
      payload: p(0, "payload"),
      note: "alg is required; there is no default (jws.py:51). The object is a josepy algorithm",
    },
    {
      api: "messages.ExternalAccountBinding.from_data",
      operation: "jwt-sign",
      function: "signature",
      protocol: "JWS",
      algorithm: [{ absent: [p(4, "hmac_alg")], default: "symmetric", note: "hmac_alg defaults to HS256 (messages.py:302)" }],
      note: "HMAC over the account key; not public-key",
    },
    {
      api: "crypto_util.make_csr",
      operation: "sign",
      function: "signature",
      algorithm: [{ fromKey: true }],
      key: p(0, "private_key_pem"),
      note: "the CSR is signed with SHA-256; the key type decides the algorithm (crypto_util.py:140). No key generation",
    },
  ],
  switches: [
    { api: "client.ClientNetwork", arg: p(3, "verify_ssl"), concern: "tls-verify", unsafe: [false], note: "verify_ssl defaults to True; False skips certificate checks (client.py:614,744)" },
  ],
  guards: [
    { api: "challenges.DNS().check_validation", as: "check", proves: "authentication", note: "returns False on a bad JWS" },
  ],
  inert: ["client", "challenges", "crypto_util", "jws", "messages", "errors", "fields", "standalone"],
};

/**
 * acme 5 (`import acme`). `ClientNetwork` signs account requests as JWS with **RS256** unless `alg`
 * is passed. `DNS.gen_validation` also defaults to RS256. `make_csr` signs with SHA-256. No key
 * generation and no post-quantum algorithm. `verify_ssl` defaults to True.
 */
export function acme() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default acme;
