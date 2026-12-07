import type { Arg, Asset, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string): Arg => ({ arg, option });
const RSA_SHA256: Asset = { family: "RSA", algorithm: "RSASSA-PKCS1-v1_5 with SHA-256", key_bits: null, function: "signature" };
const RSA_KEY: Asset = { family: "RSA", algorithm: "RSA", key_bits: null, function: "other" };

const SECURITY: LibrarySecurity = {
  library: { name: "m2crypto", ecosystem: "pypi", modules: ["M2Crypto"], modeledFor: "0.51.x" },
  types: { "RSA.RSA()": ["RSA"], "EC.EC()": ["EC"], "EVP.PKey()": ["PKey"], "SSL.Context.Context()": ["Context"] },
  crypto: [
    {
      api: "RSA.gen_key",
      operation: "keygen",
      function: "other",
      algorithm: [{ fixed: RSA_KEY }],
      keySize: p(0, "bits"),
      note: "bits and e are both required; no default size or exponent (RSA.py:363)",
    },
    {
      api: "RSA.RSA().sign",
      operation: "sign",
      function: "signature",
      algorithm: [{ absent: [p(1, "algo")], default: RSA_SHA256, note: "algo defaults to sha256 (RSA.py:266)" }, { fixed: RSA_SHA256 }],
      payload: p(0, "digest"),
    },
    {
      api: "RSA.RSA().verify",
      operation: "verify",
      function: "signature",
      algorithm: [{ absent: [p(2, "algo")], default: RSA_SHA256, note: "algo defaults to sha256 (RSA.py:284)" }],
    },
    {
      api: "RSA.RSA().sign_rsassa_pss",
      operation: "sign",
      function: "signature",
      algorithm: [{ absent: [p(1, "algo")], default: { family: "RSA", algorithm: "RSASSA-PSS with SHA-256", key_bits: null, function: "signature" }, note: "algo defaults to sha256; salt_length defaults to 20 (RSA.py:203)" }],
    },
    {
      api: "EC.gen_params",
      operation: "other",
      function: "signature",
      curve: p(0, "curve"),
      note: "curve NID is required; no default curve (EC.py:331). Weak NIDs are not filtered",
    },
    {
      api: "EC.EC().sign_dsa",
      operation: "sign",
      function: "signature",
      algorithm: [{ fromMaker: true }],
      note: "ECDSA over the key's curve (EC.py:167)",
    },
    {
      api: "EVP.PKey",
      operation: "other",
      algorithm: [{ absent: [p(2, "md")], default: "symmetric", note: "md defaults to sha256 (EVP.py:216). The key type decides the signature" }],
      note: "records the digest sign_final uses",
    },
    {
      api: "SSL.Context.Context",
      operation: "tls-config",
      note: "protocol defaults to tls, which floors at TLS 1.2 unless weak_crypto is set (Context.py:49,69-80). No cipher list is set in Python",
    },
  ],
  switches: [
    { api: "SSL.Context.Context().set_verify", arg: p(0, "mode"), concern: "tls-verify", unsafe: [0], note: "mode 0 is SSL.verify_none (SSL/__init__.py:28). set_verify is not called by Context()" },
  ],
  guards: [
    { api: "RSA.RSA().verify", as: "check", proves: "authentication", note: "returns False on a bad signature" },
  ],
  inert: ["RSA", "EC", "DSA", "DH", "EVP", "SSL", "X509", "BIO"],
};

/**
 * m2crypto 0.51 (`import M2Crypto`). `RSA.sign` / `verify` default to **SHA-256**. `gen_key` requires
 * the size and exponent. `EC.gen_params` requires a curve. `Context("tls")` floors at TLS 1.2 unless
 * `weak_crypto` is set. No post-quantum algorithm.
 */
export function m2crypto() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default m2crypto;
