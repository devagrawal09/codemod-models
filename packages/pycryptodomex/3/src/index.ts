import type { Arg, Asset, AssetTable, CryptoFunction, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

/**
 * pycryptodomex 3 (`import Cryptodome`). Same API shape as pycryptodome, under `Cryptodome`
 * instead of `Crypto`. Api paths omit that top name: `from Cryptodome.PublicKey import RSA;
 * RSA.generate(2048)` is `PublicKey.RSA.generate`. 3.24 has no ML-KEM, ML-DSA, SLH-DSA or
 * secp256k1 (those are pycryptodome 4). A keyword-only parameter is `{ arg: -1, option }`.
 */
const p = (arg: number, option: string): Arg => ({ arg, option });
const kw = (option: string): Arg => ({ arg: -1, option });
const asset = (family: string, algorithm: string, fn: CryptoFunction, key_bits: number | null = null, parameters?: string): Asset => ({ family, algorithm, ...(parameters ? { parameters } : {}), key_bits, function: fn });

const RSA = (fn: CryptoFunction, algorithm = "RSA") => asset("RSA", algorithm, fn);
const DSA = asset("DSA", "DSA", "signature");
const ELGAMAL = asset("ElGamal", "ElGamal", "public_key_encryption");

/** ECC curve names (`PublicKey/_point.py:31-44`). No secp256k1 in 3.24. */
const named = (names: string[], a: Asset): AssetTable => Object.fromEntries(names.map((n) => [n, a]));
const ec = (parameters: string, bits: number) => asset("ECDSA", `EC ${parameters}`, "other", bits, parameters);
export const ECC_CURVES: AssetTable = {
  ...named(["p192", "NIST P-192", "P-192", "prime192v1", "secp192r1", "nistp192"], ec("P-192", 192)),
  ...named(["p224", "NIST P-224", "P-224", "prime224v1", "secp224r1", "nistp224"], ec("P-224", 224)),
  ...named(["p256", "NIST P-256", "P-256", "prime256v1", "secp256r1", "nistp256"], ec("P-256", 256)),
  ...named(["p384", "NIST P-384", "P-384", "prime384v1", "secp384r1", "nistp384"], ec("P-384", 384)),
  ...named(["p521", "NIST P-521", "P-521", "prime521v1", "secp521r1", "nistp521"], ec("P-521", 521)),
  ...named(["ed25519", "Ed25519"], asset("EdDSA", "Ed25519", "signature", 256, "Ed25519")),
  ...named(["ed448", "Ed448"], asset("EdDSA", "Ed448", "signature", 448, "Ed448")),
  ...named(["curve25519", "Curve25519", "X25519"], asset("X25519", "X25519", "key_exchange", 256, "X25519")),
  ...named(["curve448", "Curve448", "X448"], asset("X448", "X448", "key_exchange", 448, "X448")),
};

const P = "PublicKey";
const S = "Signature";
const C = "Cipher";

const KEYS: CryptoOp[] = [
  { api: `${P}.RSA.generate`, operation: "keygen", function: "other", algorithm: [{ fixed: RSA("other") }], keySize: p(0, "bits"), note: "no default: bits is required; e defaults to 65537 (PublicKey/RSA.py:457)" },
  ...[`${P}.RSA.import_key`, `${P}.RSA.importKey`, `${P}.RSA.construct`].map((api): CryptoOp => ({ api, operation: "key-import", function: "other", algorithm: [{ fixed: RSA("other") }], note: "an RSA key from data: the data decides the size" })),
  { api: `${P}.ECC.generate`, operation: "keygen", function: "other", algorithm: [{ from: kw("curve"), names: ECC_CURVES }], note: "no default curve: `curve` is a required keyword (PublicKey/ECC.py:582)" },
  { api: `${P}.ECC.construct`, operation: "key-import", function: "other", algorithm: [{ from: kw("curve"), names: ECC_CURVES }], note: "the curve keyword decides" },
  { api: `${P}.ECC.import_key`, operation: "key-import", function: "other", algorithm: [{ from: p(2, "curve_name"), names: ECC_CURVES }, { fromKey: true }], note: "the key data decides the curve (NIST, Ed25519, Ed448, X25519, X448)" },
  { api: `${P}.DSA.generate`, operation: "keygen", function: "signature", algorithm: [{ fixed: DSA }], keySize: p(0, "bits"), note: "no default: bits is required (PublicKey/DSA.py:436)" },
  ...[`${P}.DSA.import_key`, `${P}.DSA.importKey`, `${P}.DSA.construct`].map((api): CryptoOp => ({ api, operation: "key-import", function: "signature", algorithm: [{ fixed: DSA }], note: "a DSA key from data: the data decides the size" })),
  { api: `${P}.ElGamal.generate`, operation: "keygen", function: "public_key_encryption", algorithm: [{ fixed: ELGAMAL }], keySize: p(0, "bits"), note: "no default: bits is required (PublicKey/ElGamal.py:34)" },
  { api: `${P}.ElGamal.construct`, operation: "key-import", function: "public_key_encryption", algorithm: [{ fixed: ELGAMAL }] },
  ...["import_x25519_public_key", "import_x25519_private_key"].map((name): CryptoOp => ({ api: `Protocol.DH.${name}`, operation: "key-import", function: "key_exchange", algorithm: [{ fixed: asset("X25519", "X25519", "key_exchange", 256, "X25519") }] })),
  ...["import_x448_public_key", "import_x448_private_key"].map((name): CryptoOp => ({ api: `Protocol.DH.${name}`, operation: "key-import", function: "key_exchange", algorithm: [{ fixed: asset("X448", "X448", "key_exchange", 448, "X448") }] })),
  ...["import_public_key", "import_private_key"].map((name): CryptoOp => ({ api: `${S}.eddsa.${name}`, operation: "key-import", function: "signature", algorithm: [{ fixed: { family: "EdDSA", algorithm: "Ed25519 or Ed448", key_bits: null, function: "signature" } }], note: "32 bytes is Ed25519, 57 bytes Ed448" })),
];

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
  { module: `${C}.PKCS1_OAEP`, asset: RSA("public_key_encryption", "RSA-OAEP"), key: p(0, "key"), methods: ["encrypt", "decrypt"], note: "OAEP with SHA-1 unless hashAlgo is given (Cipher/PKCS1_OAEP.py:67-70); the RSA key decides the size" },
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

const AGREEMENT: CryptoOp[] = [
  { api: "Protocol.DH.key_agreement", operation: "key-agreement", function: "key_exchange", algorithm: [{ fromKey: true }], key: kw("static_priv"), note: "ECDH, X25519 or X448 by the keys' curve (Protocol/DH.py)" },
  { api: "Protocol.HPKE.new", operation: "kem", function: "key_exchange", protocol: "HPKE", algorithm: [{ fromKey: true }], key: kw("receiver_key"), note: "the receiver key's curve picks the KEM: NIST P-256, P-384, P-521, X25519 or X448. No ML-KEM in 3.24 (Protocol/HPKE.py:374-398)" },
  ...["seal", "unseal"].map((m): CryptoOp => ({ api: `Protocol.HPKE.new().${m}`, operation: m === "seal" ? "encrypt" : "decrypt", function: "key_exchange", protocol: "HPKE", algorithm: [{ fromMaker: true }], ...(m === "seal" ? { payload: p(0, "plaintext") } : {}), note: "the HPKE context's receiver key decides" })),
];

const symmetric = (api: string): CryptoOp => ({ api, operation: "other", scope: "symmetric" });
const SYMMETRIC: CryptoOp[] = [
  ...["AES", "ARC2", "ARC4", "Blowfish", "CAST", "ChaCha20", "ChaCha20_Poly1305", "DES", "DES3", "Salsa20"].map((c) => symmetric(`${C}.${c}.new`)),
  ...["BLAKE2b", "BLAKE2s", "CMAC", "HMAC", "KMAC128", "KMAC256", "KangarooTwelve", "MD2", "MD4", "MD5", "Poly1305", "RIPEMD160", "SHA1", "SHA224", "SHA256", "SHA384", "SHA512", "SHA3_224", "SHA3_256", "SHA3_384", "SHA3_512", "SHAKE128", "SHAKE256", "TupleHash128", "TupleHash256", "TurboSHAKE128", "TurboSHAKE256", "cSHAKE128", "cSHAKE256", "keccak"].map((h) => symmetric(`Hash.${h}.new`)),
  ...["PBKDF1", "PBKDF2", "HKDF", "scrypt", "bcrypt", "bcrypt_check", "SP800_108_Counter"].map((k) => symmetric(`Protocol.KDF.${k}`)),
  symmetric("Protocol.SecretSharing.Shamir.split"),
  symmetric("Protocol.SecretSharing.Shamir.combine"),
  symmetric("Random.get_random_bytes"),
];

const SECURITY: LibrarySecurity = {
  library: { name: "pycryptodomex", ecosystem: "pypi", modules: ["Cryptodome"], modeledFor: "3.x" },
  types: { [`${P}.RSA.RsaKey()`]: ["RsaKey"], [`${P}.ECC.EccKey()`]: ["EccKey"], [`${P}.DSA.DsaKey()`]: ["DsaKey"] },
  crypto: [...KEYS, ...SCHEMES.flatMap(schemeOps), ...AGREEMENT, ...SYMMETRIC],
  inert: ["Util", "Math", "IO", "Random", "Hash", "Protocol.KDF", "Protocol.HPKE.AEAD", "Protocol.HPKE.MODE"],
};

/**
 * pycryptodomex 3 (`Cryptodome`): the pycryptodome API under another top-level name. RSA, DSA, ECC
 * (NIST, Ed25519/Ed448, X25519/X448), ElGamal, signature and encryption schemes made by `new(key)`,
 * ECDH and HPKE. No key size or curve has a default. 3.24 has no ML-KEM, ML-DSA or SLH-DSA.
 */
export function pycryptodomex() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default pycryptodomex;
