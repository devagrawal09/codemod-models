import type { Arg, Asset, CryptoFunction, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string): Arg => ({ arg, option });

/**
 * Submodule names from `pqcrypto/kem/__init__.py` and `pqcrypto/sign/__init__.py`
 * `_NAME_OVERRIDES`. `_setup_submodules` creates each one at import from the native module, so
 * they are not in the wheel's static surface. Each name is one parameter set.
 */
const KEMS: [string, Asset][] = [
  ...[512, 768, 1024].map((n): [string, Asset] => [`ml_kem_${n}`, { family: "ML-KEM", algorithm: `ML-KEM-${n}`, parameters: `ML-KEM-${n}`, key_bits: null, function: "key_exchange" }]),
  ...["348864", "348864f", "460896", "460896f", "6688128", "6688128f", "6960119", "6960119f", "8192128", "8192128f"].map((n): [string, Asset] => [`mceliece_${n}`, { family: "Classic-McEliece", algorithm: `Classic-McEliece-${n}`, parameters: n, key_bits: null, function: "key_exchange" }]),
  ...[653, 761, 857, 953, 1013, 1277].map((n): [string, Asset] => [`sntrup_${n}`, { family: "NTRU-Prime", algorithm: `sntrup${n}`, parameters: `sntrup${n}`, key_bits: null, function: "key_exchange" }]),
  ...[128, 192, 256].map((n): [string, Asset] => [`hqc_${n}`, { family: "HQC", algorithm: `HQC-${n}`, parameters: `HQC-${n}`, key_bits: null, function: "key_exchange" }]),
];
const SIGS: [string, Asset][] = [
  ...[44, 65, 87].map((n): [string, Asset] => [`ml_dsa_${n}`, { family: "ML-DSA", algorithm: `ML-DSA-${n}`, parameters: `ML-DSA-${n}`, key_bits: null, function: "signature" }]),
  ...["SHA2", "SHAKE"].flatMap((h) => ["128s", "128f", "192s", "192f", "256s", "256f"].map((s): [string, Asset] => {
    const algorithm = `SLH-DSA-${h}-${s.toUpperCase()}`;
    return [`slh_dsa_${h.toLowerCase()}_${s}`, { family: "SLH-DSA", algorithm, parameters: algorithm, key_bits: null, function: "signature" }];
  })),
];

export const PQCRYPTO_KEMS = Object.fromEntries(KEMS.map(([name, asset]) => [name, asset]));
export const PQCRYPTO_SIGS = Object.fromEntries(SIGS.map(([name, asset]) => [name, asset]));

const ops = (mod: string, asset: Asset, kind: "kem" | "sig"): CryptoOp[] => {
  const fn: CryptoFunction = kind === "kem" ? "key_exchange" : "signature";
  const fixed = [{ fixed: asset }];
  const base = kind === "kem" ? "kem" : "sign";
  const calls: CryptoOp[] = [
    { api: `${base}.${mod}.keygen`, operation: "keygen", function: fn, algorithm: fixed },
  ];
  if (kind === "kem") {
    calls.push(
      { api: `${base}.${mod}.encaps`, operation: "kem", function: fn, algorithm: fixed, key: p(0, "pk") },
      { api: `${base}.${mod}.decaps`, operation: "kem", function: fn, algorithm: fixed, key: p(0, "sk") },
    );
  } else {
    calls.push(
      { api: `${base}.${mod}.sign`, operation: "sign", function: fn, algorithm: fixed, key: p(0, "sk"), payload: p(1, "msg"), note: "context and hash_algorithm default to None: pure mode, not HashML-DSA / HashSLH-DSA (sign/__init__.py:11-17)" },
      { api: `${base}.${mod}.verify`, operation: "verify", function: fn, algorithm: fixed, key: p(0, "pk"), payload: p(1, "msg") },
    );
  }
  return calls;
};

const SECURITY: LibrarySecurity = {
  library: { name: "pqcrypto", ecosystem: "pypi", modules: ["pqcrypto"], modeledFor: "1.x" },
  crypto: [...KEMS.flatMap(([name, asset]) => ops(name, asset, "kem")), ...SIGS.flatMap(([name, asset]) => ops(name, asset, "sig"))],
  inert: ["HashAlgorithm", "InvalidSignatureError", "kem", "sign"],
};

/**
 * pqcrypto 1. Each algorithm is a submodule (`from pqcrypto.kem import ml_kem_512`), created at
 * import from the native module (`kem/__init__.py` `_NAME_OVERRIDES`). `keygen` / `encaps` /
 * `decaps` / `sign` / `verify` are that one parameter set. All of them are post-quantum.
 * `hash_algorithm=None` is pure ML-DSA / SLH-DSA, not the hash-then-sign mode.
 */
export function pqcrypto() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default pqcrypto;
