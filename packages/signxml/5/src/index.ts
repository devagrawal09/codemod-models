import type { Arg, Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string): Arg => ({ arg, option });
const rsa = (algorithm: string): Asset => ({ family: "RSA", algorithm, key_bits: null, function: "signature" });
const ec = (algorithm: string): Asset => ({ family: "ECDSA", algorithm, key_bits: null, function: "signature" });
const mldsa = (n: string): Asset => ({ family: "ML-DSA", algorithm: `ML-DSA-${n}`, parameters: `ML-DSA-${n}`, key_bits: null, function: "signature" });

/**
 * `SignatureMethod` names (`algorithms.py:94-113`). ML-DSA-44/65/87 are post-quantum and are not
 * the default. SHA-1 methods are refused at construction.
 */
export const SIGNXML_ALGS: AssetTable = {
  RSA_SHA256: rsa("RSASSA-PKCS1-v1_5 with SHA-256"),
  RSA_SHA224: rsa("RSASSA-PKCS1-v1_5 with SHA-224"),
  RSA_SHA384: rsa("RSASSA-PKCS1-v1_5 with SHA-384"),
  RSA_SHA512: rsa("RSASSA-PKCS1-v1_5 with SHA-512"),
  ECDSA_SHA256: ec("ECDSA with SHA-256"),
  ECDSA_SHA384: ec("ECDSA with SHA-384"),
  ECDSA_SHA512: ec("ECDSA with SHA-512"),
  DSA_SHA256: { family: "DSA", algorithm: "DSA with SHA-256", key_bits: null, function: "signature" },
  HMAC_SHA256: "symmetric",
  HMAC_SHA384: "symmetric",
  HMAC_SHA512: "symmetric",
  SHA256_RSA_MGF1: rsa("RSASSA-PSS with SHA-256"),
  SHA384_RSA_MGF1: rsa("RSASSA-PSS with SHA-384"),
  SHA512_RSA_MGF1: rsa("RSASSA-PSS with SHA-512"),
  ML_DSA_44: mldsa("44"),
  ML_DSA_65: mldsa("65"),
  ML_DSA_87: mldsa("87"),
};

const RSA_SHA256 = SIGNXML_ALGS["RSA_SHA256"] as Asset;

const ctor = (api: string): CryptoOp => ({
  api,
  operation: "other",
  function: "signature",
  protocol: "XML-DSig",
  algorithm: [
    { from: p(1, "signature_algorithm"), names: SIGNXML_ALGS },
    { absent: [p(1, "signature_algorithm")], default: RSA_SHA256, note: "signature_algorithm defaults to RSA_SHA256; digest_algorithm defaults to SHA256 (signer.py:107-108)" },
  ],
});

const sign = (api: string): CryptoOp => ({
  api,
  operation: "sign",
  function: "signature",
  protocol: "XML-DSig",
  algorithm: [{ fromMaker: true }, { absent: [p(1, "signature_algorithm")], default: RSA_SHA256, note: "XMLSigner() signs RSA-SHA256 unless signature_algorithm is passed (signer.py:107)" }],
  key: { arg: -1, option: "key" },
});

const SECURITY: LibrarySecurity = {
  library: { name: "signxml", ecosystem: "pypi", modules: ["signxml"], modeledFor: "5.x" },
  types: { "XMLSigner()": ["XMLSigner"], "signer.XMLSigner()": ["XMLSigner"], "XMLVerifier()": ["XMLVerifier"], "verifier.XMLVerifier()": ["XMLVerifier"] },
  crypto: [
    ctor("XMLSigner"),
    ctor("signer.XMLSigner"),
    sign("XMLSigner().sign"),
    sign("signer.XMLSigner().sign"),
    ...["XMLVerifier().verify", "verifier.XMLVerifier().verify"].map((api): CryptoOp => ({
      api,
      operation: "verify",
      function: "signature",
      protocol: "XML-DSig",
      algorithm: [{ fromKey: true }],
      note: "the signature method in the XML decides. The default allow-list is every non-SHA-1 method, including ML-DSA-44/65/87 when cryptography has them (verifier.py:71)",
    })),
  ],
  guards: [
    { api: "XMLVerifier().verify", as: "check", proves: "authentication", note: "raises InvalidSignature" },
    { api: "verifier.XMLVerifier().verify", as: "check", proves: "authentication" },
  ],
  inert: ["algorithms", "signer", "verifier", "exceptions", "processor", "xades"],
};

/**
 * signxml 5 (`import signxml`). `XMLSigner()` signs **RSA-SHA256** and digests SHA256 unless
 * `signature_algorithm` is passed. ML-DSA-44/65/87 are opt-in. `verify` raises `InvalidSignature`.
 */
export function signxml() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default signxml;
