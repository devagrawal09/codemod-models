import type { Arg, Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string): Arg => ({ arg, option });
const ec = (parameters: string, key_bits: number): Asset => ({ family: "ECDSA", algorithm: `ECDSA ${parameters}`, parameters, key_bits, function: "signature" });
const ed = (name: string, key_bits: number): Asset => ({ family: "EdDSA", algorithm: name, parameters: name, key_bits, function: "signature" });

/**
 * Curve objects exported by `ecdsa` (`curves.py`, re-exported from `__init__.py`).
 * `SigningKey.generate(curve=NIST192p, hashfunc=sha1)` (`keys.py:810`).
 */
export const ECDSA_CURVES: AssetTable = {
  NIST192p: ec("P-192", 192),
  NIST224p: ec("P-224", 224),
  NIST256p: ec("P-256", 256),
  NIST384p: ec("P-384", 384),
  NIST521p: ec("P-521", 521),
  SECP256k1: ec("secp256k1", 256),
  SECP112r1: ec("secp112r1", 112),
  SECP112r2: ec("secp112r2", 112),
  SECP128r1: ec("secp128r1", 128),
  SECP160r1: ec("secp160r1", 160),
  BRAINPOOLP160r1: ec("brainpoolP160r1", 160),
  BRAINPOOLP192r1: ec("brainpoolP192r1", 192),
  BRAINPOOLP224r1: ec("brainpoolP224r1", 224),
  BRAINPOOLP256r1: ec("brainpoolP256r1", 256),
  BRAINPOOLP320r1: ec("brainpoolP320r1", 320),
  BRAINPOOLP384r1: ec("brainpoolP384r1", 384),
  BRAINPOOLP512r1: ec("brainpoolP512r1", 512),
  BRAINPOOLP160t1: ec("brainpoolP160t1", 160),
  BRAINPOOLP192t1: ec("brainpoolP192t1", 192),
  BRAINPOOLP224t1: ec("brainpoolP224t1", 224),
  BRAINPOOLP256t1: ec("brainpoolP256t1", 256),
  BRAINPOOLP320t1: ec("brainpoolP320t1", 320),
  BRAINPOOLP384t1: ec("brainpoolP384t1", 384),
  BRAINPOOLP512t1: ec("brainpoolP512t1", 512),
  Ed25519: ed("Ed25519", 256),
  Ed448: ed("Ed448", 448),
};

const P192 = ECDSA_CURVES["NIST192p"] as Asset;
const ABSENT = { absent: [p(0, "curve")], default: P192, note: "curve defaults to NIST192p; hashfunc defaults to SHA-1 (keys.py:810)" };

const signMethods = ["sign", "sign_deterministic", "sign_digest", "sign_digest_deterministic"] as const;

const SECURITY: LibrarySecurity = {
  library: { name: "ecdsa", ecosystem: "pypi", modules: ["ecdsa"], modeledFor: "0.19.x" },
  types: { "SigningKey()": ["SigningKey"], "VerifyingKey()": ["VerifyingKey"], "keys.SigningKey()": ["SigningKey"], "ECDH()": ["ECDH"], "ecdh.ECDH()": ["ECDH"] },
  crypto: [
    ...["SigningKey.generate", "keys.SigningKey.generate"].map((api): CryptoOp => ({ api, operation: "keygen", function: "signature", algorithm: [{ from: p(0, "curve"), names: ECDSA_CURVES }, ABSENT], note: "the curve object decides; it is not a curve name in reach" })),
    ...["SigningKey.from_string", "SigningKey.from_pem", "SigningKey.from_der", "SigningKey.from_secret_exponent", "keys.SigningKey.from_string", "keys.SigningKey.from_pem", "keys.SigningKey.from_der", "keys.SigningKey.from_secret_exponent"].map((api): CryptoOp => ({ api, operation: "key-import", function: "signature", algorithm: [{ from: p(1, "curve"), names: ECDSA_CURVES }, { absent: [p(1, "curve")], default: P192, note: "curve defaults to NIST192p (keys.py:834,885)" }], note: "a key from bytes or PEM; the curve argument decides" })),
    ...["SigningKey()", "keys.SigningKey()", "SigningKey.generate()", "keys.SigningKey.generate()"].flatMap((r) =>
      signMethods.map((m): CryptoOp => ({ api: `${r}.${m}`, operation: "sign", function: "signature", algorithm: [{ fromMaker: true }], payload: p(0, "data"), note: "the key's curve decides. hashfunc=None uses the key's hash (SHA-1 when the key was generated with the default) (keys.py:1457)" })),
    ),
    ...["VerifyingKey.from_string", "VerifyingKey.from_pem", "VerifyingKey.from_der", "VerifyingKey.from_public_point", "keys.VerifyingKey.from_string", "keys.VerifyingKey.from_pem", "keys.VerifyingKey.from_der", "keys.VerifyingKey.from_public_point"].map((api): CryptoOp => ({ api, operation: "key-import", function: "signature", algorithm: [{ from: p(1, "curve"), names: ECDSA_CURVES }, { fromKey: true }], note: "the curve argument, else the key data" })),
    ...["VerifyingKey()", "keys.VerifyingKey()"].flatMap((r): CryptoOp[] => [
      { api: `${r}.verify`, operation: "verify", function: "signature", algorithm: [{ fromMaker: true }], payload: p(1, "data"), note: "raises BadSignatureError; the key's curve decides" },
      { api: `${r}.verify_digest`, operation: "verify", function: "signature", algorithm: [{ fromMaker: true }], payload: p(1, "digest"), note: "the key's curve decides" },
    ]),
    ...["ECDH", "ecdh.ECDH"].map((api): CryptoOp => ({ api, operation: "other", function: "key_exchange", note: "no default curve: curve=None until set_curve or a loaded key (ecdh.py:53)" })),
    ...["ECDH().set_curve", "ecdh.ECDH().set_curve"].map((api): CryptoOp => ({ api, operation: "other", function: "key_exchange", algorithm: [{ from: p(0, "key_curve"), names: ECDSA_CURVES }], note: "the curve object decides (ecdh.py:103)" })),
    ...["ECDH().generate_private_key", "ecdh.ECDH().generate_private_key"].map((api): CryptoOp => ({ api, operation: "keygen", function: "key_exchange", algorithm: [{ fromMaker: true }], note: "uses the curve already set; raises if none (ecdh.py:112)" })),
    ...["ECDH().generate_sharedsecret", "ECDH().generate_sharedsecret_bytes", "ecdh.ECDH().generate_sharedsecret", "ecdh.ECDH().generate_sharedsecret_bytes"].map((api): CryptoOp => ({ api, operation: "key-agreement", function: "key_exchange", algorithm: [{ fromMaker: true }], note: "ECDH on the curve of the loaded keys (ecdh.py:302,319)" })),
  ],
  guards: ["VerifyingKey().verify", "keys.VerifyingKey().verify", "VerifyingKey().verify_digest", "keys.VerifyingKey().verify_digest"].map((api) => ({ api, as: "check" as const, proves: "authentication" as const, note: "raises BadSignatureError" })),
  inert: ["curves", "der", "ellipticcurve", "numbertheory", "util", "eddsa", "keys", "ecdh", "BadSignatureError", "BadDigestError", "MalformedPointError"],
};

/**
 * ecdsa 0.19 (`import ecdsa`). `SigningKey.generate()` defaults to NIST192p (P-192) and SHA-1 when
 * `curve` and `hashfunc` are not passed. Ed25519 and Ed448 are curves of the same API.
 * `ECDH` has no default curve. No post-quantum algorithm.
 */
export function ecdsa() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default ecdsa;
