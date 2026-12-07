import type { Arg, Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string): Arg => ({ arg, option });
const sig = (family: string, algorithm: string): Asset => ({ family, algorithm, key_bits: null, function: "signature" });

const digestName: Record<string, string> = {
  md5: "MD5",
  sha1: "SHA-1",
  sha224: "SHA-224",
  sha256: "SHA-256",
  sha384: "SHA-384",
  sha512: "SHA-512",
};

/** Hash names the sign and verify functions accept (`_openssl/asymmetric.py:1285`). No default: the argument is required. */
function hashes(family: string, prefix: string, raw = false): AssetTable {
  const table: AssetTable = {};
  for (const [name, digest] of Object.entries(digestName)) table[name] = sig(family, `${prefix} with ${digest}`);
  if (raw) table["raw"] = sig(family, `${prefix} raw`);
  return table;
}

export const OSCRYPTO_ALGS: AssetTable = {
  rsa: { family: "RSA", algorithm: "RSA", key_bits: null, function: "other" },
  dsa: { family: "DSA", algorithm: "DSA", key_bits: null, function: "signature" },
  ec: { family: "ECDSA", algorithm: "ECDSA", key_bits: null, function: "signature" },
};

export const OSCRYPTO_PKCS1: AssetTable = hashes("RSA", "RSASSA-PKCS1-v1_5", true);
export const OSCRYPTO_PSS: AssetTable = hashes("RSA", "RSASSA-PSS");
export const OSCRYPTO_DSA: AssetTable = hashes("DSA", "DSA");
export const OSCRYPTO_ECDSA: AssetTable = hashes("ECDSA", "ECDSA");

const OAEP: Asset = { family: "RSA", algorithm: "RSAES-OAEP with SHA-1", key_bits: null, function: "public_key_encryption" };
const PKCS1_ENC: Asset = { family: "RSA", algorithm: "RSAES-PKCS1-v1_5", key_bits: null, function: "public_key_encryption" };
const DH: Asset = { family: "DH", algorithm: "DH", key_bits: null, function: "key_exchange" };

const sign = (api: string, names: AssetTable, hashArg: number): CryptoOp => ({
  api,
  operation: "sign",
  function: "signature",
  algorithm: [{ from: p(hashArg, "hash_algorithm"), names }],
  key: p(0, "private_key"),
  payload: p(1, "data"),
  note: "hash_algorithm is required. md5 and sha1 are accepted. No default digest (_openssl/asymmetric.py:1506)",
});

const verify = (api: string, names: AssetTable): CryptoOp => ({
  api,
  operation: "verify",
  function: "signature",
  algorithm: [{ from: p(3, "hash_algorithm"), names }],
  key: p(0, "certificate_or_public_key"),
  payload: p(2, "data"),
  note: "hash_algorithm is required. Raises SignatureError (_openssl/asymmetric.py:1084)",
});

const SECURITY: LibrarySecurity = {
  library: { name: "oscrypto", ecosystem: "pypi", modules: ["oscrypto"], modeledFor: "1.x" },
  types: {
    "asymmetric.PrivateKey()": ["PrivateKey"],
    "asymmetric.PublicKey()": ["PublicKey"],
    "asymmetric.Certificate()": ["Certificate"],
    "tls.TLSSession()": ["TLSSession"],
    "tls.TLSSocket()": ["TLSSocket"],
  },
  crypto: [
    {
      api: "asymmetric.generate_pair",
      operation: "keygen",
      function: "other",
      algorithm: [{ from: p(0, "algorithm"), names: OSCRYPTO_ALGS }],
      keySize: p(1, "bit_size"),
      curve: p(2, "curve"),
      note: "algorithm is required. bit_size=None and curve=None are rejected: no default size or curve. RSA exponent is 65537. RSA sizes 1024, 2048, 3072, 4096. Curves secp256r1, secp384r1, secp521r1 (_openssl/asymmetric.py:291,353,372). The mac and win backends have the same signature",
    },
    {
      api: "asymmetric.generate_dh_parameters",
      operation: "keygen",
      function: "key_exchange",
      algorithm: [{ fixed: DH }],
      keySize: p(0, "bit_size"),
      note: "bit_size is required, 512 to 4096 and divisible by 64. No default (_openssl/asymmetric.py:497)",
    },
    sign("asymmetric.rsa_pkcs1v15_sign", OSCRYPTO_PKCS1, 2),
    sign("asymmetric.rsa_pss_sign", OSCRYPTO_PSS, 2),
    sign("asymmetric.dsa_sign", OSCRYPTO_DSA, 2),
    sign("asymmetric.ecdsa_sign", OSCRYPTO_ECDSA, 2),
    verify("asymmetric.rsa_pkcs1v15_verify", OSCRYPTO_PKCS1),
    verify("asymmetric.rsa_pss_verify", OSCRYPTO_PSS),
    verify("asymmetric.dsa_verify", OSCRYPTO_DSA),
    verify("asymmetric.ecdsa_verify", OSCRYPTO_ECDSA),
    {
      api: "asymmetric.rsa_pkcs1v15_encrypt",
      operation: "encrypt",
      function: "public_key_encryption",
      algorithm: [{ fixed: PKCS1_ENC }],
      key: p(0, "certificate_or_public_key"),
      payload: p(1, "data"),
      note: "PKCS#1 v1.5. No algorithm argument (_openssl/asymmetric.py:864)",
    },
    {
      api: "asymmetric.rsa_pkcs1v15_decrypt",
      operation: "decrypt",
      function: "public_key_encryption",
      algorithm: [{ fixed: PKCS1_ENC }],
      key: p(0, "private_key"),
    },
    {
      api: "asymmetric.rsa_oaep_encrypt",
      operation: "encrypt",
      function: "public_key_encryption",
      algorithm: [{ fixed: OAEP }],
      key: p(0, "certificate_or_public_key"),
      payload: p(1, "data"),
      note: "OAEP hash is SHA-1, not an argument. Same on mac and win (_openssl/asymmetric.py:913)",
    },
    {
      api: "asymmetric.rsa_oaep_decrypt",
      operation: "decrypt",
      function: "public_key_encryption",
      algorithm: [{ fixed: OAEP }],
      key: p(0, "private_key"),
      note: "OAEP hash is SHA-1 (_openssl/asymmetric.py:936)",
    },
    ...["asymmetric.load_private_key", "asymmetric.load_public_key", "asymmetric.load_pkcs12", "keys.parse_private", "keys.parse_public", "keys.parse_pkcs12"].map((api): CryptoOp => ({
      api,
      operation: "key-import",
      function: "other",
      algorithm: [{ fromKey: true }],
      note: "the key bytes decide the algorithm and size",
    })),
    ...["asymmetric.load_certificate", "keys.parse_certificate"].map((api): CryptoOp => ({
      api,
      operation: "cert-parse",
      function: "other",
      protocol: "X.509",
      note: "the certificate's key and signature algorithm are data, not code",
    })),
    {
      api: "asymmetric.dump_private_key",
      operation: "key-export",
      function: "other",
      algorithm: [{ fromKey: true }],
      key: p(0, "private_key"),
      note: "a passphrase encrypts the PKCS#8 with AES-256-CBC and PBKDF2-HMAC-SHA256. target_ms defaults to 200, floored at 10000 iterations (asymmetric.py:255,323-329)",
    },
    {
      api: "tls.TLSSession",
      operation: "tls-config",
      protocol: "TLS",
      note: "protocol defaults to TLSv1, TLSv1.1 and TLSv1.2. SSLv3 is allowed if named. No TLS 1.3. The cipher list includes AES-CBC-SHA and 3DES (DES-CBC3-SHA). manual_validation defaults to False, which verifies the peer (_openssl/tls.py:100,141-142,229,232-248). mac and win use the same protocol default",
    },
    {
      api: "tls.TLSSocket",
      operation: "tls-config",
      protocol: "TLS",
      note: "session defaults to TLSSession(), so an omitted session allows TLS 1.0 (_openssl/tls.py:441-442)",
    },
  ],
  switches: [
    { api: "tls.TLSSession", arg: p(0, "protocol"), concern: "tls-version", unsafe: "absent", note: "omitted protocol allows TLSv1, TLSv1.1 and TLSv1.2 (_openssl/tls.py:141-142)" },
    { api: "tls.TLSSession", arg: p(1, "manual_validation"), concern: "tls-verify", unsafe: [true], note: "True sets SSL_VERIFY_NONE (_openssl/tls.py:229)" },
    { api: "tls.TLSSocket", arg: p(3, "session"), concern: "tls-version", unsafe: "absent", note: "omitted session is TLSSession(), which allows TLS 1.0 (_openssl/tls.py:441-442)" },
  ],
  guards: ["asymmetric.rsa_pkcs1v15_verify", "asymmetric.rsa_pss_verify", "asymmetric.dsa_verify", "asymmetric.ecdsa_verify"].map((api) => ({
    api,
    as: "check" as const,
    proves: "authentication" as const,
    note: "raises SignatureError",
  })),
  inert: [
    "asymmetric",
    "keys",
    "kdf",
    "kdf.pbkdf1",
    "kdf.pbkdf2",
    "kdf.pkcs12_kdf",
    "symmetric",
    "symmetric.aes_cbc_no_padding_decrypt",
    "symmetric.aes_cbc_no_padding_encrypt",
    "symmetric.aes_cbc_pkcs7_decrypt",
    "symmetric.aes_cbc_pkcs7_encrypt",
    "symmetric.des_cbc_pkcs5_decrypt",
    "symmetric.des_cbc_pkcs5_encrypt",
    "symmetric.rc2_cbc_pkcs5_decrypt",
    "symmetric.rc2_cbc_pkcs5_encrypt",
    "symmetric.rc4_decrypt",
    "symmetric.rc4_encrypt",
    "symmetric.tripledes_cbc_pkcs5_decrypt",
    "symmetric.tripledes_cbc_pkcs5_encrypt",
    "tls",
    "trust_list",
    "util",
    "errors",
  ],
};

/**
 * oscrypto 1 (`import oscrypto`). `generate_pair` requires the algorithm and the size or curve;
 * there is no default. `rsa_oaep_encrypt` is OAEP with **SHA-1**. `TLSSession()` allows **TLS 1.0**.
 * No post-quantum algorithm.
 */
export function oscrypto() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default oscrypto;
