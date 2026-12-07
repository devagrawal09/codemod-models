import type { Arg, Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string): Arg => ({ arg, option });
const mldsa = (n: string): Asset => ({ family: "ML-DSA", algorithm: `ML-DSA-${n}`, parameters: `ml-dsa-${n}/1`, key_bits: null, function: "signature" });

/** Scheme strings `CryptoSigner.generate_*` accepts (`signer/_constants.py`). */
export const SS_LIB_SCHEMES: AssetTable = {
  "rsassa-pss-sha256": { family: "RSA", algorithm: "RSASSA-PSS with SHA-256", key_bits: null, function: "signature" },
  "ecdsa-sha2-nistp256": { family: "ECDSA", algorithm: "ECDSA P-256", parameters: "P-256", key_bits: 256, function: "signature" },
  "ecdsa-sha2-nistp384": { family: "ECDSA", algorithm: "ECDSA P-384", parameters: "P-384", key_bits: 384, function: "signature" },
  ed25519: { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature" },
  "ml-dsa-44/1": mldsa("44"),
  "ml-dsa-65/1": mldsa("65"),
  "ml-dsa-87/1": mldsa("87"),
};

const RSA3072 = { family: "RSA", algorithm: "RSASSA-PSS with SHA-256", key_bits: 3072, function: "signature" } as const;
const P256 = SS_LIB_SCHEMES["ecdsa-sha2-nistp256"] as Asset;
const ML65 = SS_LIB_SCHEMES["ml-dsa-65/1"] as Asset;

const SECURITY: LibrarySecurity = {
  library: { name: "securesystemslib", ecosystem: "pypi", modules: ["securesystemslib"], modeledFor: "1.x" },
  types: { "signer.CryptoSigner()": ["CryptoSigner"] },
  crypto: [
    {
      api: "signer.CryptoSigner.generate_rsa",
      operation: "keygen",
      function: "signature",
      algorithm: [
        { from: p(1, "scheme"), names: SS_LIB_SCHEMES },
        { absent: [p(1, "scheme")], default: RSA3072, note: "scheme defaults to rsassa-pss-sha256; size defaults to 3072; exponent is 65537 (_crypto_signer.py:359-377)" },
      ],
      keySize: p(2, "size"),
    },
    {
      api: "signer.CryptoSigner.generate_ecdsa",
      operation: "keygen",
      function: "signature",
      algorithm: [
        { from: p(1, "scheme"), names: SS_LIB_SCHEMES },
        { absent: [p(1, "scheme")], default: P256, note: "scheme defaults to ecdsa-sha2-nistp256 (_crypto_signer.py:401)" },
      ],
    },
    {
      api: "signer.CryptoSigner.generate_ed25519",
      operation: "keygen",
      function: "signature",
      algorithm: [{ fixed: SS_LIB_SCHEMES["ed25519"] as Asset }],
      note: "Ed25519 only (_crypto_signer.py:352)",
    },
    {
      api: "signer.CryptoSigner.generate_mldsa",
      operation: "keygen",
      function: "signature",
      algorithm: [
        { from: p(1, "scheme"), names: SS_LIB_SCHEMES },
        { absent: [p(1, "scheme")], default: ML65, note: "scheme defaults to ml-dsa-65/1 (_crypto_signer.py:429)" },
      ],
    },
    {
      api: "signer.CryptoSigner().sign",
      operation: "sign",
      function: "signature",
      algorithm: [{ fromMaker: true }],
      payload: p(0, "payload"),
      note: "the key's scheme decides, including ML-DSA (_crypto_signer.py:442)",
    },
  ],
  inert: ["signer", "hash", "formats"],
};

/**
 * securesystemslib 1 (`import securesystemslib`). `generate_rsa` defaults to **RSASSA-PSS SHA-256**
 * and **3072** bits. `generate_ecdsa` defaults to **P-256**. `generate_mldsa` defaults to
 * **ML-DSA-65**. `generate_ed25519` is Ed25519 only.
 */
export function securesystemslib() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default securesystemslib;
