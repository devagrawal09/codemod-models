import type { Arg, Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string): Arg => ({ arg, option });
const kw = (option: string): Arg => ({ arg: -1, option });

/** `PubKeyAlgorithm` names that `PGPKey.new` can generate (`constants.py:248-273`). No post-quantum algorithm. */
export const PGPY_ALGS: AssetTable = {
  RSAEncryptOrSign: { family: "RSA", algorithm: "RSA", key_bits: null, function: "other" },
  DSA: { family: "DSA", algorithm: "DSA", key_bits: null, function: "signature" },
  ECDSA: { family: "ECDSA", algorithm: "ECDSA", key_bits: null, function: "signature" },
  ECDH: { family: "ECDH", algorithm: "ECDH", key_bits: null, function: "key_exchange" },
  EdDSA: { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature" },
};

const sign = (api: string): CryptoOp => ({
  api,
  operation: "sign",
  function: "signature",
  algorithm: [{ fromMaker: true }],
  note: "the key's algorithm decides. hash defaults to SHA256 when the key has no hash preference (pgp.py:1934-1935)",
});

const SECURITY: LibrarySecurity = {
  library: { name: "pgpy", ecosystem: "pypi", modules: ["pgpy"], modeledFor: "0.6.x" },
  types: { "PGPKey()": ["PGPKey"], "pgp.PGPKey()": ["PGPKey"], "pgp.PGPMessage()": ["PGPMessage"], "PGPMessage()": ["PGPMessage"] },
  crypto: [
    ...["PGPKey.new", "pgp.PGPKey.new"].map((api): CryptoOp => ({
      api,
      operation: "keygen",
      function: "other",
      algorithm: [{ from: p(0, "key_algorithm"), names: PGPY_ALGS }],
      keySize: p(1, "key_size"),
      note: "key_algorithm and key_size are both required; no default (pgp.py:1587). RSA exponent is 65537. EdDSA is Ed25519",
    })),
    sign("PGPKey().sign"),
    sign("pgp.PGPKey().sign"),
    ...["PGPKey().verify", "pgp.PGPKey().verify"].map((api): CryptoOp => ({
      api,
      operation: "verify",
      function: "signature",
      algorithm: [{ fromMaker: true }],
      note: "returns a SignatureVerification that is falsy on a bad signature; it does not raise (pgp.py:2414)",
    })),
    ...["PGPKey().encrypt", "pgp.PGPKey().encrypt"].map((api): CryptoOp => ({
      api,
      operation: "encrypt",
      function: "public_key_encryption",
      algorithm: [{ fromMaker: true }],
      note: "the key wraps the session key (RSA PKCS#1 v1.5 or ECDH). The session cipher defaults to the key's first preference, else TripleDES (pgp.py:2535)",
    })),
    ...["PGPMessage().encrypt", "pgp.PGPMessage().encrypt"].map((api): CryptoOp => ({
      api,
      operation: "encrypt",
      scope: "symmetric",
      algorithm: [{ absent: [kw("cipher")], default: "symmetric", note: "cipher defaults to AES256; hash defaults to SHA256 (pgp.py:1211-1212)" }],
      note: "passphrase encryption, not public-key",
    })),
  ],
  guards: [
    { api: "PGPKey().verify", as: "check", proves: "authentication", note: "falsy SignatureVerification on a bad signature" },
    { api: "pgp.PGPKey().verify", as: "check", proves: "authentication" },
  ],
  inert: ["pgp", "constants", "errors", "packet", "symenc"],
};

/**
 * pgpy 0.6 (`import pgpy`). `PGPKey.new(algorithm, size)` has no default algorithm or size.
 * `sign` uses the key; the hash defaults to SHA256. Public-key `encrypt` wraps a session key and
 * the session cipher defaults to TripleDES when the key has no preference. Passphrase `encrypt`
 * defaults to AES256. No post-quantum algorithm.
 */
export function pgpy() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default pgpy;
