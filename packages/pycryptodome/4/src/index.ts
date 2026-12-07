import type { Arg, Asset, AssetTable, CryptoFunction, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

/**
 * pycryptodome 4 (`import Crypto`). Api paths are dotted from `Crypto` without it:
 * `from Crypto.PublicKey import RSA; RSA.generate(3072)` is `PublicKey.RSA.generate`.
 * A keyword-only parameter is `{ arg: -1, option }`.
 */
const p = (arg: number, option: string): Arg => ({ arg, option });
const kw = (option: string): Arg => ({ arg: -1, option });
const asset = (family: string, algorithm: string, fn: CryptoFunction, key_bits: number | null = null, parameters?: string): Asset => ({ family, algorithm, ...(parameters ? { parameters } : {}), key_bits, function: fn });

const RSA = (fn: CryptoFunction, algorithm = "RSA") => asset("RSA", algorithm, fn);
const DSA = asset("DSA", "DSA", "signature");
const ELGAMAL = asset("ElGamal", "ElGamal", "public_key_encryption");

/** ECC curve names (`PublicKey/_point.py:110-135`), for `ECC.generate(curve=...)` and `ECC.construct(curve=...)`. */
const named = (names: string[], a: Asset): AssetTable => Object.fromEntries(names.map((n) => [n, a]));
const ec = (parameters: string, bits: number) => asset("ECDSA", `EC ${parameters}`, "other", bits, parameters);
export const ECC_CURVES: AssetTable = {
  ...named(["p192", "NIST P-192", "P-192", "prime192v1", "secp192r1", "nistp192"], ec("P-192", 192)),
  ...named(["p224", "NIST P-224", "P-224", "prime224v1", "secp224r1", "nistp224"], ec("P-224", 224)),
  ...named(["p256", "NIST P-256", "P-256", "prime256v1", "secp256r1", "nistp256"], ec("P-256", 256)),
  ...named(["p384", "NIST P-384", "P-384", "prime384v1", "secp384r1", "nistp384"], ec("P-384", 384)),
  ...named(["p521", "NIST P-521", "P-521", "prime521v1", "secp521r1", "nistp521"], ec("P-521", 521)),
  ...named(["secp256k1", "k256", "K-256", "bitcoin"], ec("secp256k1", 256)),
  ...named(["ed25519", "Ed25519"], asset("EdDSA", "Ed25519", "signature", 256, "Ed25519")),
  ...named(["ed448", "Ed448"], asset("EdDSA", "Ed448", "signature", 448, "Ed448")),
  ...named(["curve25519", "Curve25519", "X25519"], asset("X25519", "X25519", "key_exchange", 256, "X25519")),
  ...named(["curve448", "Curve448", "X448"], asset("X448", "X448", "key_exchange", 448, "X448")),
};

/** Parameter-set members (`MLKEM.ML_KEM_768`, `MLKEM.ParamSet.ML_KEM_768`), by member name. */
const mlkem = (n: number) => asset("ML-KEM", `ML-KEM-${n}`, "key_exchange", null, `ML-KEM-${n}`);
const mldsa = (n: number) => asset("ML-DSA", `ML-DSA-${n}`, "signature", null, `ML-DSA-${n}`);
export const MLKEM_SETS: AssetTable = { ML_KEM_512: mlkem(512), ML_KEM_768: mlkem(768), ML_KEM_1024: mlkem(1024) };
export const MLDSA_SETS: AssetTable = { ML_DSA_44: mldsa(44), ML_DSA_65: mldsa(65), ML_DSA_87: mldsa(87) };
/** SLH-DSA sets of FIPS 205 and the SP 800-230 draft `_24` sets (`PublicKey/SLHDSA.py:50-158`). */
export const SLHDSA_SETS: AssetTable = Object.fromEntries(
  ["SHA2", "SHAKE"].flatMap((h) => ["128s", "128f", "192s", "192f", "256s", "256f", "128_24", "192_24", "256_24"].map((s) => {
    const name = `SLH-DSA-${h}-${s.replace("_", "-")}`;
    return [`SLH_DSA_${h}_${s}`, asset("SLH-DSA", name, "signature", null, name)];
  })),
);
export const HYBRID_SETS: AssetTable = { MLKEM768_X25519: asset("ML-KEM", "X25519MLKEM768", "key_exchange", null, "X25519+ML-KEM-768") };

const P = "PublicKey";
const S = "Signature";
const C = "Cipher";

/** Key generation and import: sizes and curves have no default. */
const KEYS: CryptoOp[] = [
  { api: `${P}.RSA.generate`, operation: "keygen", function: "other", algorithm: [{ fixed: RSA("other") }], keySize: p(0, "bits"), note: "no default: bits is required (at least 1024; the docs recommend 2048); e defaults to 65537 (PublicKey/RSA.py:577)" },
  ...[`${P}.RSA.import_key`, `${P}.RSA.importKey`, `${P}.RSA.construct`].map((api): CryptoOp => ({ api, operation: "key-import", function: "other", algorithm: [{ fixed: RSA("other") }], note: "an RSA key from data: the data decides the size" })),
  { api: `${P}.ECC.generate`, operation: "keygen", function: "other", algorithm: [{ from: kw("curve"), names: ECC_CURVES }], note: "no default curve: `curve` is a required keyword (PublicKey/ECC.py:684); it is not a curve name in reach" },
  { api: `${P}.ECC.construct`, operation: "key-import", function: "other", algorithm: [{ from: kw("curve"), names: ECC_CURVES }], note: "the curve keyword is not a curve name in reach" },
  { api: `${P}.ECC.import_key`, operation: "key-import", function: "other", algorithm: [{ from: p(2, "curve_name"), names: ECC_CURVES }, { fromKey: true }], note: "the key data decides the curve (NIST, secp256k1, Ed25519, Ed448, X25519, X448)" },
  { api: `${P}.DSA.generate`, operation: "keygen", function: "signature", algorithm: [{ fixed: DSA }], keySize: p(0, "bits"), note: "no default: bits is required (1024, 2048 or 3072) (PublicKey/DSA.py:452)" },
  ...[`${P}.DSA.import_key`, `${P}.DSA.importKey`, `${P}.DSA.construct`].map((api): CryptoOp => ({ api, operation: "key-import", function: "signature", algorithm: [{ fixed: DSA }], note: "a DSA key from data: the data decides the size" })),
  { api: `${P}.ElGamal.generate`, operation: "keygen", function: "public_key_encryption", algorithm: [{ fixed: ELGAMAL }], keySize: p(0, "bits"), note: "no default: bits is required (PublicKey/ElGamal.py:41)" },
  { api: `${P}.ElGamal.construct`, operation: "key-import", function: "public_key_encryption", algorithm: [{ fixed: ELGAMAL }] },
  ...([["MLKEM", MLKEM_SETS, asset("ML-KEM", "ML-KEM", "key_exchange")], ["MLDSA", MLDSA_SETS, asset("ML-DSA", "ML-DSA", "signature")], ["SLHDSA", SLHDSA_SETS, asset("SLH-DSA", "SLH-DSA", "signature")]] as const).flatMap(([mod, sets, family]): CryptoOp[] => [
    { api: `${P}.${mod}.generate`, operation: "keygen", function: family.function, algorithm: [{ from: kw("param_set"), names: sets }], note: "no default: param_set is a required keyword; it is not a parameter-set member in reach" },
    { api: `${P}.${mod}.construct`, operation: "key-import", function: family.function, algorithm: [{ from: kw("param_set"), names: sets }], note: "param_set is not a parameter-set member in reach" },
    { api: `${P}.${mod}.import_key`, operation: "key-import", function: family.function, algorithm: [{ fixed: family }], note: "the key data's OID decides the parameter set" },
  ]),
  { api: `${P}.Hybrid.generate`, operation: "keygen", function: "key_exchange", algorithm: [{ from: kw("param_set"), names: HYBRID_SETS }], note: "param_set is required; MLKEM768_X25519 (X-Wing) is the only member (PublicKey/Hybrid.py:38-51)" },
  ...["import_x25519_public_key", "import_x25519_private_key"].map((name): CryptoOp => ({ api: `Protocol.DH.${name}`, operation: "key-import", function: "key_exchange", algorithm: [{ fixed: asset("X25519", "X25519", "key_exchange", 256, "X25519") }] })),
  ...["import_x448_public_key", "import_x448_private_key"].map((name): CryptoOp => ({ api: `Protocol.DH.${name}`, operation: "key-import", function: "key_exchange", algorithm: [{ fixed: asset("X448", "X448", "key_exchange", 448, "X448") }] })),
  ...["import_public_key", "import_private_key"].map((name): CryptoOp => ({ api: `${S}.eddsa.${name}`, operation: "key-import", function: "signature", algorithm: [{ fixed: { family: "EdDSA", algorithm: "Ed25519 or Ed448", key_bits: null, function: "signature" } }], note: "32 bytes is Ed25519, 57 bytes Ed448 (Signature/eddsa.py:35-90)" })),
];

/**
 * A scheme object made by `new(key, ...)`: the scheme fixes the padding; the key decides the
 * family (DSS: DSA or ECDSA; eddsa: Ed25519 or Ed448) and the size. Its `sign` / `verify` /
 * `encrypt` / `decrypt` read the maker.
 */
interface Scheme {
  module: string;
  asset: Asset | null;
  key: Arg;
  methods: ("sign" | "verify" | "encrypt" | "decrypt")[];
  note: string;
}
const SCHEMES: Scheme[] = [
  { module: `${S}.pkcs1_15`, asset: RSA("signature", "RSASSA-PKCS1-v1_5"), key: p(0, "rsa_key"), methods: ["sign", "verify"], note: "PKCS#1 v1.5 signatures; the RSA key decides the size" },
  { module: `${S}.PKCS1_v1_5`, asset: RSA("signature", "RSASSA-PKCS1-v1_5"), key: p(0, "rsa_key"), methods: ["sign", "verify"], note: "legacy module, PKCS#1 v1.5 signatures; the RSA key decides the size" },
  { module: `${S}.pss`, asset: RSA("signature", "RSASSA-PSS"), key: p(0, "rsa_key"), methods: ["sign", "verify"], note: "PSS signatures; the RSA key decides the size" },
  { module: `${S}.PKCS1_PSS`, asset: RSA("signature", "RSASSA-PSS"), key: p(0, "rsa_key"), methods: ["sign", "verify"], note: "legacy module, PSS signatures; the RSA key decides the size" },
  { module: `${S}.DSS`, asset: null, key: p(0, "key"), methods: ["sign", "verify"], note: "DSA or ECDSA: the key's type and curve decide" },
  { module: `${S}.eddsa`, asset: null, key: p(0, "key"), methods: ["sign", "verify"], note: "Ed25519 or Ed448: the key's curve decides" },
  { module: `${S}.mldsa`, asset: asset("ML-DSA", "ML-DSA", "signature"), key: p(0, "key"), methods: ["sign", "verify"], note: "ML-DSA (FIPS 204): the key's parameter set decides" },
  { module: `${S}.slhdsa`, asset: asset("SLH-DSA", "SLH-DSA", "signature"), key: p(0, "key"), methods: ["sign", "verify"], note: "SLH-DSA (FIPS 205): the key's parameter set decides" },
  { module: `${C}.PKCS1_OAEP`, asset: RSA("public_key_encryption", "RSA-OAEP"), key: p(0, "key"), methods: ["encrypt", "decrypt"], note: "OAEP with SHA-1 unless hashAlgo is given (Cipher/PKCS1_OAEP.py:79-83); the RSA key decides the size" },
  { module: `${C}.oaep`, asset: RSA("public_key_encryption", "RSA-OAEP"), key: p(0, "rsa_key"), methods: ["encrypt", "decrypt"], note: "OAEP, hashmod required; the RSA key decides the size" },
  { module: `${C}.PKCS1_v1_5`, asset: RSA("public_key_encryption", "RSAES-PKCS1-v1_5"), key: p(0, "key"), methods: ["encrypt", "decrypt"], note: "PKCS#1 v1.5 encryption; the RSA key decides the size" },
];
const schemeOps = (s: Scheme): CryptoOp[] => {
  const fn: CryptoFunction = s.methods[0] === "sign" ? "signature" : "public_key_encryption";
  const rules = s.asset ? [{ fromKey: true as const }, { fixed: s.asset }] : [{ fromKey: true as const }];
  return [
    { api: `${s.module}.new`, operation: "other", function: fn, algorithm: rules, key: s.key, note: s.note },
    ...s.methods.map((m): CryptoOp => ({ api: `${s.module}.new().${m}`, operation: m, function: fn, algorithm: [{ fromMaker: true }, ...(s.asset ? [{ fixed: s.asset }] : [])], ...(m === "sign" ? { payload: p(0, "msg_hash") } : m === "encrypt" ? { payload: p(0, "message") } : {}), note: s.note })),
  ];
};

/** Key agreement and HPKE (RFC 9180): the keys decide. */
const AGREEMENT: CryptoOp[] = [
  { api: "Protocol.DH.key_agreement", operation: "key-agreement", function: "key_exchange", algorithm: [{ fromKey: true }], key: kw("static_priv"), note: "ECDH, X25519 or X448 by the keys' curve; static_priv, eph_priv and their public halves are keywords (Protocol/DH.py:108)" },
  { api: "Protocol.HPKE.new", operation: "kem", function: "key_exchange", protocol: "HPKE", algorithm: [{ fromKey: true }], key: kw("receiver_key"), note: "the receiver key's type picks the KEM: an EC/X25519/X448 key, an ML-KEM key or a hybrid MLKEM768-X25519 key (Protocol/HPKE.py:65-98)" },
  ...["seal", "unseal"].map((m): CryptoOp => ({ api: `Protocol.HPKE.new().${m}`, operation: m === "seal" ? "encrypt" : "decrypt", function: "key_exchange", protocol: "HPKE", algorithm: [{ fromMaker: true }], ...(m === "seal" ? { payload: p(0, "plaintext") } : {}), note: "the HPKE context's receiver key decides" })),
];

/** Ciphers, hashes, MACs, KDFs, secret sharing and randomness: outside a public-key inventory. */
const symmetric = (api: string): CryptoOp => ({ api, operation: "other", scope: "symmetric" });
const SYMMETRIC: CryptoOp[] = [
  ...["AES", "AEGIS", "ARC2", "ARC4", "Blowfish", "CAST", "ChaCha20", "ChaCha20_Poly1305", "DES", "DES3", "Salsa20"].map((c) => symmetric(`${C}.${c}.new`)),
  ...["BLAKE2b", "BLAKE2s", "CMAC", "HMAC", "KMAC128", "KMAC256", "KangarooTwelve", "MD2", "MD4", "MD5", "Poly1305", "RIPEMD160", "SHA1", "SHA224", "SHA256", "SHA384", "SHA512", "SHA3_224", "SHA3_256", "SHA3_384", "SHA3_512", "SHAKE128", "SHAKE256", "TupleHash128", "TupleHash256", "TurboSHAKE128", "TurboSHAKE256", "cSHAKE128", "cSHAKE256", "keccak"].map((h) => symmetric(`Hash.${h}.new`)),
  ...["PBKDF1", "PBKDF2", "HKDF", "scrypt", "bcrypt", "bcrypt_check", "SP800_108_Counter", "argon2", "argon2_hash", "argon2_check"].map((k) => symmetric(`Protocol.KDF.${k}`)),
  symmetric("Protocol.SecretSharing.Shamir.split"),
  symmetric("Protocol.SecretSharing.Shamir.combine"),
  symmetric("Random.get_random_bytes"),
];

const SECURITY: LibrarySecurity = {
  library: { name: "pycryptodome", ecosystem: "pypi", modules: ["Crypto"], modeledFor: "4.x" },
  types: { [`${P}.RSA.RsaKey()`]: ["RsaKey"], [`${P}.ECC.EccKey()`]: ["EccKey"], [`${P}.DSA.DsaKey()`]: ["DsaKey"], [`${P}.MLKEM.MLKEMKey()`]: ["MLKEMKey"], [`${P}.MLDSA.MLDSAKey()`]: ["MLDSAKey"], [`${P}.SLHDSA.SLHDSAKey()`]: ["SLHDSAKey"], [`${P}.Hybrid.HybridKey()`]: ["HybridKey"] },
  crypto: [...KEYS, ...SCHEMES.flatMap(schemeOps), ...AGREEMENT, ...SYMMETRIC],
  inert: ["Util", "Math", "IO", "Random", "Hash", "Protocol.KDF", `${P}.MLKEM.ParamSet`, `${P}.MLDSA.ParamSet`, `${P}.SLHDSA.ParamSet`, `${P}.Hybrid.ParamSet`, "Protocol.HPKE.AEAD", "Protocol.HPKE.MODE"],
};

/**
 * pycryptodome 4 (`Crypto`): RSA, DSA, ECC (NIST, secp256k1, Ed25519/Ed448, X25519/X448), ElGamal,
 * ML-KEM, ML-DSA, SLH-DSA and the X-Wing hybrid; signature and encryption schemes made by `new(key)`;
 * ECDH and HPKE. No key size, curve or parameter set has a default.
 */
export function pycryptodome() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default pycryptodome;
