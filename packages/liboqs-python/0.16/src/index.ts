import type { Arg, Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string): Arg => ({ arg, option });
const kem = (algorithm: string, parameters: string): Asset => ({ family: "ML-KEM", algorithm, parameters, key_bits: null, function: "key_exchange" });
const sig = (family: string, algorithm: string): Asset => ({ family, algorithm, parameters: algorithm, key_bits: null, function: "signature" });

/**
 * Mechanism names this package passes to liboqs (`oqs.py:405,651`). The Python wheel does not
 * embed the list: 0.16.0.2 installs liboqs 0.16.0 (`oqs.py:173-176`). These are that release's
 * ML-KEM, ML-DSA and Falcon parameter-set names. Any other mechanism string is still a liboqs
 * algorithm (the `OQS` fallback): BIKE, HQC, Classic McEliece, FrodoKEM, NTRU, SLH-DSA, MAYO,
 * CROSS, XMSS, LMS.
 */
export const OQS_KEMS: AssetTable = {
  "ML-KEM-512": kem("ML-KEM-512", "ML-KEM-512"),
  "ML-KEM-768": kem("ML-KEM-768", "ML-KEM-768"),
  "ML-KEM-1024": kem("ML-KEM-1024", "ML-KEM-1024"),
};
export const OQS_SIGS: AssetTable = {
  "ML-DSA-44": sig("ML-DSA", "ML-DSA-44"),
  "ML-DSA-65": sig("ML-DSA", "ML-DSA-65"),
  "ML-DSA-87": sig("ML-DSA", "ML-DSA-87"),
  "ML-DSA-44-extmu": sig("ML-DSA", "ML-DSA-44-extmu"),
  "ML-DSA-65-extmu": sig("ML-DSA", "ML-DSA-65-extmu"),
  "ML-DSA-87-extmu": sig("ML-DSA", "ML-DSA-87-extmu"),
  "Falcon-512": sig("FN-DSA", "Falcon-512"),
  "Falcon-1024": sig("FN-DSA", "Falcon-1024"),
  "Falcon-padded-512": sig("FN-DSA", "Falcon-padded-512"),
  "Falcon-padded-1024": sig("FN-DSA", "Falcon-padded-1024"),
  "XMSS-sha2_20_512": sig("LMS-XMSS", "XMSS-sha2_20_512"),
};
const OQS_KEM: Asset = { family: "OQS", algorithm: "liboqs KEM", key_bits: null, function: "key_exchange" };
const OQS_SIG: Asset = { family: "OQS", algorithm: "liboqs signature", key_bits: null, function: "signature" };

const kemOf = (api: string): CryptoOp => ({
  api,
  operation: "kem",
  function: "key_exchange",
  algorithm: [{ from: p(0, "alg_name"), names: OQS_KEMS }, { fixed: OQS_KEM }],
  note: "alg_name is required. A name not in OQS_KEMS is still a liboqs KEM (oqs.py:405-419)",
});
const sigOf = (api: string, stateful = false): CryptoOp => ({
  api,
  operation: "other",
  function: "signature",
  algorithm: [{ from: p(0, "alg_name"), names: OQS_SIGS }, { fixed: stateful ? sig("LMS-XMSS", "XMSS or LMS") : OQS_SIG }],
  note: stateful ? "alg_name is an XMSS or LMS mechanism (oqs.py:979-982, serialize.py:163)" : "alg_name is required (oqs.py:651)",
});

const SECURITY: LibrarySecurity = {
  library: { name: "liboqs-python", ecosystem: "pypi", modules: ["oqs"], modeledFor: "0.16.x" },
  types: { "KeyEncapsulation()": ["KeyEncapsulation"], "Signature()": ["Signature"], "StatefulSignature()": ["StatefulSignature"] },
  crypto: [
    kemOf("KeyEncapsulation"),
    kemOf("oqs.KeyEncapsulation"),
    ...["KeyEncapsulation()", "oqs.KeyEncapsulation()"].flatMap((r): CryptoOp[] => [
      { api: `${r}.generate_keypair`, operation: "keygen", function: "key_exchange", algorithm: [{ fromMaker: true }] },
      { api: `${r}.generate_keypair_seed`, operation: "keygen", function: "key_exchange", algorithm: [{ fromMaker: true }], note: "derandomized keygen (oqs.py:463)" },
      { api: `${r}.encap_secret`, operation: "kem", function: "key_exchange", algorithm: [{ fromMaker: true }], key: p(0, "public_key") },
      { api: `${r}.decap_secret`, operation: "kem", function: "key_exchange", algorithm: [{ fromMaker: true }] },
      { api: `${r}.export_secret_key`, operation: "key-export", function: "key_exchange", algorithm: [{ fromMaker: true }] },
    ]),
    sigOf("Signature"),
    sigOf("oqs.Signature"),
    ...["Signature()", "oqs.Signature()"].flatMap((r): CryptoOp[] => [
      { api: `${r}.generate_keypair`, operation: "keygen", function: "signature", algorithm: [{ fromMaker: true }] },
      { api: `${r}.sign`, operation: "sign", function: "signature", algorithm: [{ fromMaker: true }], payload: p(0, "message") },
      { api: `${r}.sign_with_ctx_str`, operation: "sign", function: "signature", algorithm: [{ fromMaker: true }], payload: p(0, "message") },
      { api: `${r}.verify`, operation: "verify", function: "signature", algorithm: [{ fromMaker: true }], payload: p(0, "message"), key: p(2, "public_key") },
      { api: `${r}.verify_with_ctx_str`, operation: "verify", function: "signature", algorithm: [{ fromMaker: true }], payload: p(0, "message"), key: p(3, "public_key") },
      { api: `${r}.export_secret_key`, operation: "key-export", function: "signature", algorithm: [{ fromMaker: true }] },
    ]),
    sigOf("StatefulSignature", true),
    sigOf("oqs.StatefulSignature", true),
    ...["StatefulSignature()", "oqs.StatefulSignature()"].flatMap((r): CryptoOp[] => [
      { api: `${r}.generate_keypair`, operation: "keygen", function: "signature", algorithm: [{ fromMaker: true }] },
      { api: `${r}.sign`, operation: "sign", function: "signature", algorithm: [{ fromMaker: true }], payload: p(0, "message") },
      { api: `${r}.verify`, operation: "verify", function: "signature", algorithm: [{ fromMaker: true }], payload: p(0, "message"), key: p(2, "public_key") },
    ]),
    { api: "serialize.gen_or_load_stateful_signature_key", operation: "keygen", function: "signature", algorithm: [{ from: p(0, "key_name"), names: OQS_SIGS }, { fixed: sig("LMS-XMSS", "XMSS or LMS") }], note: "XMSS / XMSSMT only (serialize.py:30-32)" },
  ],
  inert: ["get_enabled_kem_mechanisms", "get_supported_kem_mechanisms", "get_enabled_sig_mechanisms", "get_supported_sig_mechanisms", "is_kem_enabled", "serialize"],
};

/**
 * liboqs-python 0.16 (`import oqs`). Every algorithm is post-quantum: the `alg_name` string is a
 * liboqs mechanism. ML-KEM, ML-DSA and Falcon names are spelled out; any other name is still a
 * liboqs algorithm (`family: "OQS"`). There is no classical algorithm and no default mechanism.
 */
export function liboqsPython() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default liboqsPython;
