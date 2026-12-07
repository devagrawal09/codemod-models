import type { Arg, Asset, AssetTable, CryptoFunction, CryptoOp, CryptoOperation, LibrarySecurity } from "@codemod-models/security-facts-1";

/**
 * pyca/cryptography 51. Api paths are dotted from the top package (`cryptography`), the way an
 * import names them: `from cryptography.hazmat.primitives.asymmetric import rsa` then
 * `rsa.generate_private_key(...)` is `hazmat.primitives.asymmetric.rsa.generate_private_key`.
 * A key class's method is written on the class (`...rsa.RSAPrivateKey().sign`, reached through a
 * declared type) and on each call that makes such a key (`...rsa.generate_private_key().sign`).
 * Arguments are Python parameters: `{ arg, option }` is the parameter `option`, passed by that
 * keyword or at position `arg` (counting after `self`).
 */
const A = "hazmat.primitives.asymmetric";

const p = (arg: number, option: string): Arg => ({ arg, option });

const asset = (family: string, algorithm: string, function_: CryptoFunction, key_bits: number | null = null, parameters?: string): Asset => ({ family, algorithm, ...(parameters ? { parameters } : {}), key_bits, function: function_ });

const RSA = (f: CryptoFunction) => asset("RSA", "RSA", f);
const ECDSA = asset("ECDSA", "ECDSA", "signature");
const ECDH = asset("ECDH", "ECDH", "key_exchange");
const DSA = asset("DSA", "DSA", "signature");
const DH = asset("DH", "DH", "key_exchange");
const ED25519 = asset("EdDSA", "Ed25519", "signature", 256, "Ed25519");
const ED448 = asset("EdDSA", "Ed448", "signature", 448, "Ed448");
const X25519 = asset("X25519", "X25519", "key_exchange", 256, "X25519");
const X448 = asset("X448", "X448", "key_exchange", 448, "X448");
const MLKEM = (n: 768 | 1024) => asset("ML-KEM", `ML-KEM-${n}`, "key_exchange", null, `ML-KEM-${n}`);
const MLDSA = (n: 44 | 65 | 87) => asset("ML-DSA", `ML-DSA-${n}`, "signature", null, `ML-DSA-${n}`);

/**
 * The curve classes of `ec` (ec.py:222-288), by class name: `ec.SECP256R1()` (an instance, the
 * documented form) or the class itself. A key made on one is used for ECDSA or ECDH.
 */
const curve = (parameters: string, key_bits: number): Asset => asset("ECDSA", `EC ${parameters}`, "other", key_bits, parameters);
export const EC_CURVES: AssetTable = {
  SECP192R1: curve("P-192", 192),
  SECP224R1: curve("P-224", 224),
  SECP256R1: curve("P-256", 256),
  SECP384R1: curve("P-384", 384),
  SECP521R1: curve("P-521", 521),
  SECP256K1: curve("secp256k1", 256),
  BrainpoolP224R1: curve("brainpoolP224r1", 224),
  BrainpoolP256R1: curve("brainpoolP256r1", 256),
  BrainpoolP320R1: curve("brainpoolP320r1", 320),
  BrainpoolP384R1: curve("brainpoolP384r1", 384),
  BrainpoolP512R1: curve("brainpoolP512r1", 512),
};

/** `hpke.KEM` members (bindings/_rust/openssl/hpke.pyi:8-16), by member name: `hpke.KEM.MLKEM768_X25519`. */
export const HPKE_KEMS: AssetTable = {
  X25519: X25519,
  P256: asset("ECDH", "ECDH P-256", "key_exchange", 256, "P-256"),
  P384: asset("ECDH", "ECDH P-384", "key_exchange", 384, "P-384"),
  P521: asset("ECDH", "ECDH P-521", "key_exchange", 521, "P-521"),
  MLKEM768: MLKEM(768),
  MLKEM1024: MLKEM(1024),
  MLKEM768_X25519: asset("ML-KEM", "X25519MLKEM768", "key_exchange", null, "X25519+ML-KEM-768"),
  MLKEM1024_P384: asset("ML-KEM", "MLKEM1024P384", "key_exchange", null, "P-384+ML-KEM-1024"),
};

/** A method of a key class: what it does and which parameter holds the signed or encrypted data. */
interface Method {
  operation: CryptoOperation;
  function?: CryptoFunction;
  payload?: Arg;
  /** For a key agreement: the peer's key, the same type and curve as the receiver. */
  key?: Arg;
  /** The asset when the method's own class does not decide it (ECDH on an EC key). */
  asset?: Asset;
  /** The method returns a value of this key class (`public_key`). */
  makes?: string;
  note?: string;
}

/**
 * A key class: its path, the calls that make one (besides another class's `makes`), what a
 * method of it does, and the asset when the class decides it (null: a loaded key of any type).
 */
interface KeyClass {
  path: string;
  makers: string[];
  asset: Asset | null;
  /** The class fixes the algorithm (Ed25519, ML-KEM-768); otherwise the key that made it decides the size or curve. */
  fixed: boolean;
  methods: Record<string, Method>;
}

/** `private_bytes` / `public_bytes`, and the `_raw` forms the fixed-size key classes (Ed25519, X25519, ML-KEM, ML-DSA) have. */
const exportMethods = (kind: "private" | "public", raw = true): Record<string, Method> => {
  const name = kind === "private" ? "private_bytes" : "public_bytes";
  return { [name]: { operation: "key-export", function: "other" }, ...(raw ? { [`${name}_raw`]: { operation: "key-export", function: "other" } } : {}) };
};

const signerOf = (pub: string, sign: Arg, extra: Record<string, Method> = {}, raw = true): Record<string, Method> => ({ sign: { operation: "sign", function: "signature", payload: sign }, public_key: { operation: "other", function: "other", makes: pub }, ...exportMethods("private", raw), ...extra });
const verifierOf = (verify: Arg, extra: Record<string, Method> = {}, raw = true): Record<string, Method> => ({ verify: { operation: "verify", function: "signature", payload: verify }, ...exportMethods("public", raw), ...extra });

const CLASSES: KeyClass[] = [
  // rsa.py:18-157, 164-170
  { path: `${A}.rsa.RSAPrivateKey`, makers: [`${A}.rsa.generate_private_key`, `${A}.rsa.RSAPrivateNumbers().private_key`], asset: RSA("signature"), fixed: false, methods: signerOf(`${A}.rsa.RSAPublicKey`, p(0, "data"), { decrypt: { operation: "decrypt", function: "public_key_encryption", note: "the padding argument (OAEP or PKCS1v15) is the scheme; the key decides the size" }, private_numbers: { operation: "key-export", function: "other", note: "RSA CRT components (rsa.py:52)" } }, false) },
  { path: `${A}.rsa.RSAPublicKey`, makers: [`${A}.rsa.RSAPublicNumbers().public_key`], asset: RSA("signature"), fixed: false, methods: verifierOf(p(1, "data"), { encrypt: { operation: "encrypt", function: "public_key_encryption", payload: p(0, "plaintext"), note: "the padding argument (OAEP or PKCS1v15) is the scheme; the key decides the size" }, recover_data_from_signature: { operation: "verify", function: "signature" }, public_numbers: { operation: "key-export", function: "other", note: "e and n (rsa.py:100)" } }, false) },
  // ec.py:66-215, 344-358; EllipticCurvePublicKey.from_encoded_point (ec.py:183)
  { path: `${A}.ec.EllipticCurvePrivateKey`, makers: [`${A}.ec.generate_private_key`, `${A}.ec.derive_private_key`, `${A}.ec.EllipticCurvePrivateNumbers().private_key`], asset: ECDSA, fixed: false, methods: signerOf(`${A}.ec.EllipticCurvePublicKey`, p(0, "data"), { exchange: { operation: "key-agreement", function: "key_exchange", asset: ECDH, key: p(1, "peer_public_key"), note: "ECDH on the key's curve: the peer key has the same curve" }, private_numbers: { operation: "key-export", function: "other", note: "the private scalar and public numbers (ec.py:107)" } }, false) },
  { path: `${A}.ec.EllipticCurvePublicKey`, makers: [`${A}.ec.EllipticCurvePublicKey.from_encoded_point`, `${A}.ec.EllipticCurvePublicNumbers().public_key`], asset: ECDSA, fixed: false, methods: verifierOf(p(1, "data"), { public_numbers: { operation: "key-export", function: "other", note: "x, y and the curve (ec.py:156)" } }, false) },
  // dsa.py:22-192 (deprecated in 51)
  { path: `${A}.dsa.DSAParameters`, makers: [`${A}.dsa.generate_parameters`], asset: DSA, fixed: false, methods: { generate_private_key: { operation: "keygen", function: "signature", makes: `${A}.dsa.DSAPrivateKey` } } },
  { path: `${A}.dsa.DSAPrivateKey`, makers: [`${A}.dsa.generate_private_key`, `${A}.dsa.DSAPrivateNumbers().private_key`], asset: DSA, fixed: false, methods: signerOf(`${A}.dsa.DSAPublicKey`, p(0, "data"), { private_numbers: { operation: "key-export", function: "signature", note: "x and the public numbers (dsa.py:71); DSA is deprecated since 51" } }, false) },
  { path: `${A}.dsa.DSAPublicKey`, makers: [`${A}.dsa.DSAPublicNumbers().public_key`], asset: DSA, fixed: false, methods: verifierOf(p(1, "data"), { public_numbers: { operation: "key-export", function: "signature", note: "y and the parameter numbers (dsa.py:119); DSA is deprecated since 51" } }, false) },
  // dh.py:19-165 (deprecated in 50); serialization.load_pem_parameters / load_der_parameters are DH (serialization/base.py:14-15)
  { path: `${A}.dh.DHParameters`, makers: [`${A}.dh.generate_parameters`, "hazmat.primitives.serialization.load_pem_parameters", "hazmat.primitives.serialization.load_der_parameters"], asset: DH, fixed: false, methods: { generate_private_key: { operation: "keygen", function: "key_exchange", makes: `${A}.dh.DHPrivateKey` } } },
  { path: `${A}.dh.DHPrivateKey`, makers: [`${A}.dh.DHPrivateNumbers().private_key`], asset: DH, fixed: false, methods: { exchange: { operation: "key-agreement", function: "key_exchange", key: p(0, "peer_public_key") }, public_key: { operation: "other", function: "other", makes: `${A}.dh.DHPublicKey` }, private_bytes: { operation: "key-export", function: "other" }, private_numbers: { operation: "key-export", function: "key_exchange", note: "x and the public numbers (dh.py:136); finite-field DH is deprecated since 50" } } },
  { path: `${A}.dh.DHPublicKey`, makers: [`${A}.dh.DHPublicNumbers().public_key`], asset: DH, fixed: false, methods: { public_bytes: { operation: "key-export", function: "other" }, public_numbers: { operation: "key-export", function: "key_exchange", note: "y and the parameter numbers (dh.py:70); finite-field DH is deprecated since 50" } } },
  // ed25519.py, ed448.py
  { path: `${A}.ed25519.Ed25519PrivateKey`, makers: [`${A}.ed25519.Ed25519PrivateKey.generate`, `${A}.ed25519.Ed25519PrivateKey.from_private_bytes`], asset: ED25519, fixed: true, methods: signerOf(`${A}.ed25519.Ed25519PublicKey`, p(0, "data")) },
  { path: `${A}.ed25519.Ed25519PublicKey`, makers: [`${A}.ed25519.Ed25519PublicKey.from_public_bytes`], asset: ED25519, fixed: true, methods: verifierOf(p(1, "data")) },
  { path: `${A}.ed448.Ed448PrivateKey`, makers: [`${A}.ed448.Ed448PrivateKey.generate`, `${A}.ed448.Ed448PrivateKey.from_private_bytes`], asset: ED448, fixed: true, methods: signerOf(`${A}.ed448.Ed448PublicKey`, p(0, "data")) },
  { path: `${A}.ed448.Ed448PublicKey`, makers: [`${A}.ed448.Ed448PublicKey.from_public_bytes`], asset: ED448, fixed: true, methods: verifierOf(p(1, "data")) },
  // x25519.py, x448.py
  ...([["x25519", "X25519", X25519], ["x448", "X448", X448]] as const).flatMap(([mod, name, a]): KeyClass[] => [
    { path: `${A}.${mod}.${name}PrivateKey`, makers: [`${A}.${mod}.${name}PrivateKey.generate`, `${A}.${mod}.${name}PrivateKey.from_private_bytes`], asset: a, fixed: true, methods: { exchange: { operation: "key-agreement", function: "key_exchange", key: p(0, "peer_public_key") }, public_key: { operation: "other", function: "other", makes: `${A}.${mod}.${name}PublicKey` }, ...exportMethods("private") } },
    { path: `${A}.${mod}.${name}PublicKey`, makers: [`${A}.${mod}.${name}PublicKey.from_public_bytes`], asset: a, fixed: true, methods: exportMethods("public") },
  ]),
  // mlkem.py: MLKEM768*, MLKEM1024*
  ...([768, 1024] as const).flatMap((n): KeyClass[] => [
    { path: `${A}.mlkem.MLKEM${n}PrivateKey`, makers: [`${A}.mlkem.MLKEM${n}PrivateKey.generate`, `${A}.mlkem.MLKEM${n}PrivateKey.from_seed_bytes`], asset: MLKEM(n), fixed: true, methods: { decapsulate: { operation: "kem", function: "key_exchange" }, public_key: { operation: "other", function: "other", makes: `${A}.mlkem.MLKEM${n}PublicKey` }, ...exportMethods("private") } },
    { path: `${A}.mlkem.MLKEM${n}PublicKey`, makers: [`${A}.mlkem.MLKEM${n}PublicKey.from_public_bytes`], asset: MLKEM(n), fixed: true, methods: { encapsulate: { operation: "kem", function: "key_exchange" }, ...exportMethods("public") } },
  ]),
  // mldsa.py: MLDSA44*, MLDSA65*, MLDSA87*
  ...([44, 65, 87] as const).flatMap((n): KeyClass[] => [
    { path: `${A}.mldsa.MLDSA${n}PrivateKey`, makers: [`${A}.mldsa.MLDSA${n}PrivateKey.generate`, `${A}.mldsa.MLDSA${n}PrivateKey.from_seed_bytes`], asset: MLDSA(n), fixed: true, methods: signerOf(`${A}.mldsa.MLDSA${n}PublicKey`, p(0, "data"), { sign_mu: { operation: "sign", function: "signature" } }) },
    { path: `${A}.mldsa.MLDSA${n}PublicKey`, makers: [`${A}.mldsa.MLDSA${n}PublicKey.from_public_bytes`], asset: MLDSA(n), fixed: true, methods: verifierOf(p(1, "data"), { verify_mu: { operation: "verify", function: "signature" } }) },
  ]),
];

/** Loaders: the key material decides the type (RSA, EC, Ed25519, ML-DSA …), which code does not show. */
const S = "hazmat.primitives.serialization";
const PRIVATE_LOADERS = [`${S}.load_pem_private_key`, `${S}.load_der_private_key`, `${S}.load_ssh_private_key`];
const PUBLIC_LOADERS = [`${S}.load_pem_public_key`, `${S}.load_der_public_key`, `${S}.load_ssh_public_key`];
const CERTS = ["x509.load_pem_x509_certificate", "x509.load_der_x509_certificate", "x509.Certificate", "x509.CertificateBuilder().sign"];
const CSRS = ["x509.load_pem_x509_csr", "x509.load_der_x509_csr", "x509.CertificateSigningRequest", "x509.CertificateSigningRequestBuilder().sign"];
const LOADED_KEY = "the key material decides the algorithm and size; the type is not in code";

/** Methods of a key whose type code does not show: any of the key classes' methods. */
const ANY_PRIVATE: Record<string, Method> = { sign: { operation: "sign", function: "signature", payload: p(0, "data") }, decrypt: { operation: "decrypt", function: "public_key_encryption" }, exchange: { operation: "key-agreement", function: "key_exchange" }, decapsulate: { operation: "kem", function: "key_exchange" }, public_key: { operation: "other", function: "other" }, private_numbers: { operation: "key-export", function: "other", note: "RSA, EC, DSA and DH only; Ed25519, X25519, ML-KEM and ML-DSA have no numbers object" }, ...exportMethods("private") };
const ANY_PUBLIC: Record<string, Method> = { verify: { operation: "verify", function: "signature", payload: p(1, "data") }, encrypt: { operation: "encrypt", function: "public_key_encryption", payload: p(0, "plaintext") }, encapsulate: { operation: "kem", function: "key_exchange" }, public_numbers: { operation: "key-export", function: "other", note: "RSA, EC, DSA and DH only" }, ...exportMethods("public") };

function keyOps(): { ops: CryptoOp[]; types: Record<string, string[]>; results: Record<string, string> } {
  const ops: CryptoOp[] = [];
  const types: Record<string, string[]> = {};
  const results: Record<string, string> = {};
  const makersOf = new Map<string, string[]>(CLASSES.map((c) => [c.path, [...c.makers]]));
  for (const c of CLASSES) for (const [name, m] of Object.entries(c.methods)) if (m.makes) makersOf.get(m.makes)!.push(`${c.path}().${name}`, ...c.makers.map((maker) => `${maker}().${name}`));
  // a method that makes a key (`public_key`) is also reached on keys other methods made
  for (let round = 0; round < 2; round++)
    for (const c of CLASSES) for (const [name, m] of Object.entries(c.methods)) if (m.makes) for (const maker of makersOf.get(c.path)!) { const made = `${maker}().${name}`; if (!makersOf.get(m.makes)!.includes(made)) makersOf.get(m.makes)!.push(made); }
  for (const c of CLASSES) {
    types[`${c.path}()`] = [c.path.split(".").pop()!];
    for (const maker of c.makers) results[maker] = `${c.path}()`;
    const receivers = [...new Set([`${c.path}()`, ...makersOf.get(c.path)!.map((maker) => `${maker}()`)])];
    for (const [name, m] of Object.entries(c.methods)) {
      const fixedAsset = m.asset ?? c.asset!;
      const fixedRule = { fixed: { ...fixedAsset, function: m.function ?? fixedAsset.function } };
      for (const receiver of receivers) {
        const api = `${receiver}.${name}`;
        if (m.makes) results[api] = `${m.makes}()`;
        if (name === "private_numbers" || name === "public_numbers") results[api] = `${c.path.replace(/Key$/, "Numbers")}()`;
        ops.push({
          api,
          operation: m.operation,
          ...(m.function ? { function: m.function } : {}),
          algorithm: c.fixed ? [fixedRule] : m.asset ? [fixedRule] : [{ fromMaker: true }, fixedRule],
          ...(m.payload !== undefined ? { payload: m.payload } : {}),
          ...(m.key !== undefined ? { key: m.key } : {}),
          ...(m.note ? { note: m.note } : c.fixed ? {} : { note: "the key that made the receiver decides the size or curve; not in reach" }),
        });
      }
    }
  }
  const anyKey = (makers: string[], methods: Record<string, Method>) => {
    for (const maker of makers) for (const [name, m] of Object.entries(methods)) ops.push({ api: `${maker}().${name}`, operation: m.operation, ...(m.function ? { function: m.function } : {}), algorithm: [{ fromMaker: true }], ...(m.payload !== undefined ? { payload: m.payload } : {}), note: LOADED_KEY });
  };
  anyKey(PRIVATE_LOADERS, ANY_PRIVATE);
  anyKey([...PRIVATE_LOADERS.map((l) => `${l}().public_key`), ...PUBLIC_LOADERS, ...CERTS.map((c) => `${c}().public_key`), ...CSRS.map((c) => `${c}().public_key`)], ANY_PUBLIC);
  // The loader/PKI union has its own modeled receiver surface, not one concrete key class.
  for (const origin of [...PRIVATE_LOADERS, ...PUBLIC_LOADERS, ...CERTS, ...CSRS,
    ...[...PRIVATE_LOADERS, ...CERTS, ...CSRS].map((api) => `${api}().public_key`)]) {
    results[origin] = `${origin}()`;
  }
  return { ops, types, results };
}

/** Calls that make a key or key parameters, with the defaults the library has (none: every size and curve is required). */
const MAKERS: CryptoOp[] = [
  { api: `${A}.rsa.generate_private_key`, operation: "keygen", function: "other", algorithm: [{ fixed: RSA("other") }], keySize: p(1, "key_size"), note: "no default: public_exponent (3 or 65537) and key_size (at least 1024) are required (rsa.py:164-182)" },
  { api: `${A}.ec.generate_private_key`, operation: "keygen", function: "other", algorithm: [{ from: p(0, "curve"), names: EC_CURVES }], note: "no default curve: the curve argument is required (bindings/_rust/openssl/ec.pyi:38); it is not a curve class in reach" },
  { api: `${A}.ec.derive_private_key`, operation: "key-import", function: "other", algorithm: [{ from: p(1, "curve"), names: EC_CURVES }], note: "the private value is given; the curve argument is not a curve class in reach" },
  { api: `${A}.ec.EllipticCurvePublicKey.from_encoded_point`, operation: "key-import", function: "other", algorithm: [{ from: p(0, "curve"), names: EC_CURVES }], note: "the curve argument is not a curve class in reach" },
  { api: `${A}.dsa.generate_private_key`, operation: "keygen", function: "signature", algorithm: [{ fixed: DSA }], keySize: p(0, "key_size"), note: "no default: key_size is required, one of 1024, 2048, 3072, 4096 (dsa.py:172-192); DSA is deprecated since 51" },
  { api: `${A}.dsa.generate_parameters`, operation: "keygen", function: "signature", algorithm: [{ fixed: DSA }], keySize: p(0, "key_size"), note: "no default: key_size is required, one of 1024, 2048, 3072, 4096; DSA is deprecated since 51" },
  { api: `${A}.dh.generate_parameters`, operation: "keygen", function: "key_exchange", algorithm: [{ fixed: DH }], keySize: p(1, "key_size"), note: "no default: generator and key_size are required (bindings/_rust/openssl/dh.pyi:43); finite-field DH is deprecated since 50" },
  ...[`${S}.load_pem_parameters`, `${S}.load_der_parameters`].map((api): CryptoOp => ({ api, operation: "key-import", function: "key_exchange", algorithm: [{ fixed: DH }], note: "DH parameters from data: the size is in the data (deprecated since 50)" })),
  ...([["ed25519", "Ed25519", ED25519], ["ed448", "Ed448", ED448], ["x25519", "X25519", X25519], ["x448", "X448", X448]] as const).flatMap(([mod, name, a]): CryptoOp[] => [
    { api: `${A}.${mod}.${name}PrivateKey.generate`, operation: "keygen", function: a.function, algorithm: [{ fixed: a }] },
    { api: `${A}.${mod}.${name}PrivateKey.from_private_bytes`, operation: "key-import", function: a.function, algorithm: [{ fixed: a }] },
    { api: `${A}.${mod}.${name}PublicKey.from_public_bytes`, operation: "key-import", function: a.function, algorithm: [{ fixed: a }] },
  ]),
  ...([768, 1024] as const).flatMap((n): CryptoOp[] => [
    { api: `${A}.mlkem.MLKEM${n}PrivateKey.generate`, operation: "keygen", function: "key_exchange", algorithm: [{ fixed: MLKEM(n) }] },
    { api: `${A}.mlkem.MLKEM${n}PrivateKey.from_seed_bytes`, operation: "key-import", function: "key_exchange", algorithm: [{ fixed: MLKEM(n) }] },
    { api: `${A}.mlkem.MLKEM${n}PublicKey.from_public_bytes`, operation: "key-import", function: "key_exchange", algorithm: [{ fixed: MLKEM(n) }] },
  ]),
  ...([44, 65, 87] as const).flatMap((n): CryptoOp[] => [
    { api: `${A}.mldsa.MLDSA${n}PrivateKey.generate`, operation: "keygen", function: "signature", algorithm: [{ fixed: MLDSA(n) }] },
    { api: `${A}.mldsa.MLDSA${n}PrivateKey.from_seed_bytes`, operation: "key-import", function: "signature", algorithm: [{ fixed: MLDSA(n) }] },
    { api: `${A}.mldsa.MLDSA${n}PublicKey.from_public_bytes`, operation: "key-import", function: "signature", algorithm: [{ fixed: MLDSA(n) }] },
  ]),
];

/**
 * Numbers objects rebuild a key from its components. The constructor holds the material;
 * `private_key` / `public_key` returns the key class. Sizes are in the integers, not a default.
 */
const NUMBERS: CryptoOp[] = [
  { api: `${A}.rsa.RSAPublicNumbers`, operation: "key-import", function: "other", algorithm: [{ fixed: RSA("other") }], note: "e and n (bindings/_rust/openssl/rsa.pyi:44-50). The modulus decides the size" },
  { api: `${A}.rsa.RSAPublicNumbers().public_key`, operation: "key-import", function: "other", algorithm: [{ fixed: RSA("other") }], note: "rebuilds the public key (rsa.pyi:50)" },
  { api: `${A}.rsa.RSAPrivateNumbers`, operation: "key-import", function: "other", algorithm: [{ fixed: RSA("other") }], note: "p, q, d, dmp1, dmq1, iqmp and public_numbers (rsa.pyi:12-22). unsafe_skip_rsa_key_validation defaults to false (rsa.pyi:37-42)" },
  { api: `${A}.rsa.RSAPrivateNumbers().private_key`, operation: "key-import", function: "other", algorithm: [{ fixed: RSA("signature") }], note: "rebuilds the private key (rsa.pyi:37-42)" },
  { api: `${A}.ec.EllipticCurvePublicNumbers`, operation: "key-import", function: "other", algorithm: [{ from: p(2, "curve"), names: EC_CURVES }], note: "x, y and the curve class (ec.pyi:24-28). The curve argument is not a curve class in reach" },
  { api: `${A}.ec.EllipticCurvePublicNumbers().public_key`, operation: "key-import", function: "other", algorithm: [{ fromMaker: true }, { fixed: ECDSA }], note: "rebuilds the public key; the numbers' curve decides" },
  { api: `${A}.ec.EllipticCurvePrivateNumbers`, operation: "key-import", function: "other", algorithm: [{ fromMaker: true }, { fixed: ECDSA }], note: "private_value and public_numbers (ec.pyi:12-15). The curve is the public numbers'" },
  { api: `${A}.ec.EllipticCurvePrivateNumbers().private_key`, operation: "key-import", function: "other", algorithm: [{ fromMaker: true }, { fixed: ECDSA }], note: "rebuilds the private key (ec.pyi:16-18)" },
  { api: `${A}.dsa.DSAPublicNumbers`, operation: "key-import", function: "signature", algorithm: [{ fixed: DSA }], note: "y and parameter_numbers (dsa.pyi:21-24); DSA is deprecated since 51" },
  { api: `${A}.dsa.DSAPublicNumbers().public_key`, operation: "key-import", function: "signature", algorithm: [{ fixed: DSA }], note: "dsa.pyi:29" },
  { api: `${A}.dsa.DSAPrivateNumbers`, operation: "key-import", function: "signature", algorithm: [{ fixed: DSA }], note: "x and public_numbers (dsa.pyi:13-14); DSA is deprecated since 51" },
  { api: `${A}.dsa.DSAPrivateNumbers().private_key`, operation: "key-import", function: "signature", algorithm: [{ fixed: DSA }], note: "dsa.pyi:19" },
  { api: `${A}.dsa.DSAParameterNumbers`, operation: "key-import", function: "signature", algorithm: [{ fixed: DSA }], note: "p, q, g (dsa.pyi:31-32); DSA is deprecated since 51" },
  { api: `${A}.dsa.DSAParameterNumbers().parameters`, operation: "key-import", function: "signature", algorithm: [{ fixed: DSA }], note: "dsa.pyi:39" },
  { api: `${A}.dh.DHPublicNumbers`, operation: "key-import", function: "key_exchange", algorithm: [{ fixed: DH }], note: "y and parameter_numbers (dh.pyi:23-26); finite-field DH is deprecated since 50" },
  { api: `${A}.dh.DHPublicNumbers().public_key`, operation: "key-import", function: "key_exchange", algorithm: [{ fixed: DH }], note: "dh.pyi:27" },
  { api: `${A}.dh.DHPrivateNumbers`, operation: "key-import", function: "key_exchange", algorithm: [{ fixed: DH }], note: "x and public_numbers (dh.pyi:15-16); finite-field DH is deprecated since 50" },
  { api: `${A}.dh.DHPrivateNumbers().private_key`, operation: "key-import", function: "key_exchange", algorithm: [{ fixed: DH }], note: "dh.pyi:17" },
  { api: `${A}.dh.DHParameterNumbers`, operation: "key-import", function: "key_exchange", algorithm: [{ fixed: DH }], note: "p, g, optional q (dh.pyi:33-34); finite-field DH is deprecated since 50" },
  { api: `${A}.dh.DHParameterNumbers().parameters`, operation: "key-import", function: "key_exchange", algorithm: [{ fixed: DH }], note: "dh.pyi:35" },
];

/** Loading keys, certificates and stores: the data decides. */
const LOADERS: CryptoOp[] = [
  ...[...PRIVATE_LOADERS, ...PUBLIC_LOADERS, `${S}.load_ssh_public_identity`, `${S}.pkcs12.load_key_and_certificates`, `${S}.pkcs12.load_pkcs12`].map((api): CryptoOp => ({ api, operation: "key-import", function: "other", algorithm: [{ fromKey: true }], note: LOADED_KEY })),
  ...["x509.Certificate()", "x509.load_pem_x509_certificate()", "x509.load_der_x509_certificate()", "x509.CertificateBuilder().sign()", "x509.CertificateSigningRequest()", "x509.load_pem_x509_csr()", "x509.load_der_x509_csr()", "x509.CertificateSigningRequestBuilder().sign()", "x509.CertificateRevocationList()", "x509.load_pem_x509_crl()", "x509.load_der_x509_crl()", "x509.CertificateRevocationListBuilder().sign()"].map((api): CryptoOp => ({ api: `${api}.public_bytes`, operation: "cert-parse", function: "other", protocol: "X.509", note: "serializes the certificate, CSR or CRL (bindings/_rust/x509.pyi public_bytes). The inverse of load_pem/load_der; the object's key and signature algorithm are data, not code" })),
  ...["load_pem_x509_certificate", "load_der_x509_certificate", "load_pem_x509_certificates", "load_pem_x509_csr", "load_der_x509_csr", "load_pem_x509_crl", "load_der_x509_crl"].map((name): CryptoOp => ({ api: `x509.${name}`, operation: "cert-parse", function: "other", protocol: "X.509", note: "the certificate's key and signature algorithm are data, not code" })),
  ...[...CERTS, ...CSRS].map((c): CryptoOp => ({ api: `${c}().public_key`, operation: "key-export", function: "other", protocol: "X.509", algorithm: [{ fromKey: true }], note: "extracts the public key already embedded in the parsed certificate or request; that key decides the algorithm" })),
];

/** Signing certificates and messages, and verifying chains. A builder's `sign` takes the issuer's key. */
const PKI: CryptoOp[] = [
  ...["CertificateBuilder", "CertificateSigningRequestBuilder", "CertificateRevocationListBuilder"].map((b): CryptoOp => ({ api: `x509.${b}().sign`, operation: "sign", function: "signature", protocol: "X.509", algorithm: [{ fromKey: true }], key: p(0, "private_key"), note: "the private key's type decides (RSA with rsa_padding, ECDSA, Ed25519, Ed448, ML-DSA); `algorithm` is the hash only (x509/base.py:258,524,725)" })),
  ...["x509.Certificate()", ...CERTS.filter((c) => c !== "x509.Certificate").map((c) => `${c}()`)].map((c): CryptoOp => ({ api: `${c}.verify_directly_issued_by`, operation: "cert-verify", function: "signature", protocol: "X.509", note: "the issuer certificate's key decides" })),
  ...["x509.CertificateRevocationList()", "x509.load_pem_x509_crl()", "x509.load_der_x509_crl()", "x509.CertificateRevocationListBuilder().sign()"].map((c): CryptoOp => ({ api: `${c}.is_signature_valid`, operation: "cert-verify", function: "signature", protocol: "X.509", algorithm: [{ fromKey: true }], key: p(0, "public_key"), note: "the issuer's public key decides" })),
  ...["ServerVerifier", "ClientVerifier"].map((v): CryptoOp => ({ api: `x509.verification.${v}().verify`, operation: "cert-verify", function: "signature", protocol: "X.509", note: "the chain's certificates decide the algorithms (x509.verification)" })),
  ...["build_server_verifier", "build_client_verifier"].map((b): CryptoOp => ({ api: `x509.verification.PolicyBuilder().${b}().verify`, operation: "cert-verify", function: "signature", protocol: "X.509", note: "the chain's certificates decide the algorithms (x509.verification)" })),
  { api: `${S}.SSHCertificateBuilder().sign`, operation: "sign", function: "signature", protocol: "SSH", algorithm: [{ fromKey: true }], key: p(0, "private_key"), note: "the CA key's type decides (serialization/ssh.py:1688)" },
  { api: `${S}.pkcs7.PKCS7SignatureBuilder().sign`, operation: "sign", function: "signature", protocol: "S/MIME", algorithm: [{ fromKey: true }], key: { chain: "add_signer", arg: 1, option: "private_key" }, note: "each add_signer key decides (RSA or EC)" },
  { api: `${S}.pkcs7.PKCS7EnvelopeBuilder().encrypt`, operation: "encrypt", function: "public_key_encryption", protocol: "S/MIME", algorithm: [{ fixed: RSA("public_key_encryption") }], note: "recipients' RSA certificates (add_recipient); the certificate decides the size" },
  ...[`${S}.pkcs7.pkcs7_decrypt_pem`, `${S}.pkcs7.pkcs7_decrypt_der`, `${S}.pkcs7.pkcs7_decrypt_smime`].map((api): CryptoOp => ({ api, operation: "decrypt", function: "public_key_encryption", protocol: "S/MIME", algorithm: [{ fixed: RSA("public_key_encryption") }], key: p(2, "private_key"), note: "the recipient's RSA key decides the size" })),
];

/** HPKE (RFC 9180): the suite's KEM decides; `hpke.KEM.MLKEM768_X25519` is a hybrid post-quantum KEM. */
const HPKE: CryptoOp[] = [
  { api: "hazmat.primitives.hpke.Suite", operation: "kem", function: "key_exchange", protocol: "HPKE", algorithm: [{ from: p(0, "kem"), names: HPKE_KEMS }], note: "the KEM argument is not an hpke.KEM member in reach" },
  ...["encrypt", "decrypt"].map((m): CryptoOp => ({ api: `hazmat.primitives.hpke.Suite().${m}`, operation: m === "encrypt" ? "encrypt" : "decrypt", function: "key_exchange", protocol: "HPKE", algorithm: [{ fromMaker: true }], ...(m === "encrypt" ? { payload: p(0, "plaintext") } : {}), note: "the suite's KEM decides; the suite is not made in reach" })),
  ...([["MLKEM768X25519", "X25519MLKEM768", "X25519+ML-KEM-768"], ["MLKEM1024P384", "MLKEM1024P384", "P-384+ML-KEM-1024"]] as const).flatMap(([name, algorithm, parameters]) =>
    ["PrivateKey", "PublicKey"].map((kind): CryptoOp => ({ api: `hazmat.primitives.hpke.${name}${kind}`, operation: "key-import", function: "key_exchange", protocol: "HPKE", algorithm: [{ fixed: asset("ML-KEM", algorithm, "key_exchange", null, parameters) }], note: "a hybrid HPKE key built from an ML-KEM key and a classical key" })),
  ),
  ...(["PrivateKey", "PublicKey"] as const).map((kind): CryptoOp => ({ api: `${S}.MLDSA44Ed25519${kind}`, operation: "key-import", function: "signature", protocol: "SSH", algorithm: [{ fixed: asset("ML-DSA", "ML-DSA-44+Ed25519", "signature", null, "ML-DSA-44+Ed25519") }], note: "OpenSSH ssh-mldsa44-ed25519 composite key (serialization/ssh.py:600-666)" })),
];

/** Hash, MAC, KDF, symmetric cipher, Fernet, OTP and random APIs: outside a public-key inventory. */
const symmetric = (api: string): CryptoOp => ({ api, operation: "other", scope: "symmetric" });
const SYMMETRIC: CryptoOp[] = [
  "fernet.Fernet", "fernet.MultiFernet", "fernet.Fernet.generate_key",
  "hazmat.primitives.ciphers.Cipher", "hazmat.primitives.ciphers.aead.AESGCM", "hazmat.primitives.ciphers.aead.AESGCMSIV", "hazmat.primitives.ciphers.aead.AESCCM", "hazmat.primitives.ciphers.aead.AESOCB3", "hazmat.primitives.ciphers.aead.AESSIV", "hazmat.primitives.ciphers.aead.ChaCha20Poly1305",
  "hazmat.primitives.hashes.Hash", "hazmat.primitives.hmac.HMAC", "hazmat.primitives.cmac.CMAC", "hazmat.primitives.poly1305.Poly1305",
  "hazmat.primitives.kdf.hkdf.HKDF", "hazmat.primitives.kdf.hkdf.HKDFExpand", "hazmat.primitives.kdf.pbkdf2.PBKDF2HMAC", "hazmat.primitives.kdf.scrypt.Scrypt", "hazmat.primitives.kdf.argon2.Argon2id", "hazmat.primitives.kdf.argon2.Argon2i", "hazmat.primitives.kdf.argon2.Argon2d", "hazmat.primitives.kdf.concatkdf.ConcatKDFHash", "hazmat.primitives.kdf.concatkdf.ConcatKDFHMAC", "hazmat.primitives.kdf.kbkdf.KBKDFHMAC", "hazmat.primitives.kdf.kbkdf.KBKDFCMAC", "hazmat.primitives.kdf.x963kdf.X963KDF",
  "hazmat.primitives.keywrap.aes_key_wrap", "hazmat.primitives.keywrap.aes_key_unwrap", "hazmat.primitives.keywrap.aes_key_wrap_with_padding", "hazmat.primitives.keywrap.aes_key_unwrap_with_padding",
  "hazmat.primitives.twofactor.hotp.HOTP", "hazmat.primitives.twofactor.totp.TOTP",
].map(symmetric);

/** Names that are not operations: hash and padding objects passed to one, encodings, curve classes, OIDs, errors. */
const INERT = [
  "exceptions", "utils", "hazmat.primitives.hashes", "hazmat.primitives.constant_time", "hazmat.primitives.padding",
  `${A}.padding`, `${A}.utils`, `${A}.types`, `${A}.ec.ECDSA`, `${A}.ec.ECDH`, `${A}.ec.get_curve_for_oid`, ...Object.keys(EC_CURVES).map((c) => `${A}.ec.${c}`),
  `${S}.Encoding`, `${S}.PrivateFormat`, `${S}.PublicFormat`, `${S}.ParameterFormat`, `${S}.NoEncryption`, `${S}.BestAvailableEncryption`, `${S}.ssh_key_fingerprint`,
  `${S}.pkcs12.serialize_key_and_certificates`, `${S}.pkcs12.serialize_java_truststore`,
  "hazmat.primitives.hpke.KEM", "hazmat.primitives.hpke.KDF", "hazmat.primitives.hpke.AEAD",
  "x509.Name", "x509.NameAttribute", "x509.NameOID", "x509.oid", "x509.random_serial_number", "x509.SubjectAlternativeName", "x509.DNSName", "x509.BasicConstraints", "x509.KeyUsage", "x509.ExtendedKeyUsage", "x509.verification.PolicyBuilder", "x509.verification.Store",
];

const keys = keyOps();

const SECURITY: LibrarySecurity = {
  library: { name: "cryptography", ecosystem: "pypi", modules: ["cryptography"], modeledFor: "51.x" },
  results: keys.results,
  types: {
    ...keys.types,
    "x509.Certificate()": ["Certificate"],
    "x509.CertificateSigningRequest()": ["CertificateSigningRequest"],
    "x509.CertificateRevocationList()": ["CertificateRevocationList"],
    "x509.CertificateBuilder()": ["CertificateBuilder"],
    "x509.CertificateSigningRequestBuilder()": ["CertificateSigningRequestBuilder"],
    "x509.CertificateRevocationListBuilder()": ["CertificateRevocationListBuilder"],
    "x509.verification.ServerVerifier()": ["ServerVerifier"],
    "x509.verification.ClientVerifier()": ["ClientVerifier"],
    [`${S}.SSHCertificateBuilder()`]: ["SSHCertificateBuilder"],
    [`${S}.pkcs7.PKCS7SignatureBuilder()`]: ["PKCS7SignatureBuilder"],
    [`${S}.pkcs7.PKCS7EnvelopeBuilder()`]: ["PKCS7EnvelopeBuilder"],
    "hazmat.primitives.hpke.Suite()": ["Suite"],
    [`${A}.rsa.RSAPrivateNumbers()`]: ["RSAPrivateNumbers"],
    [`${A}.rsa.RSAPublicNumbers()`]: ["RSAPublicNumbers"],
    [`${A}.ec.EllipticCurvePrivateNumbers()`]: ["EllipticCurvePrivateNumbers"],
    [`${A}.ec.EllipticCurvePublicNumbers()`]: ["EllipticCurvePublicNumbers"],
    [`${A}.dsa.DSAPrivateNumbers()`]: ["DSAPrivateNumbers"],
    [`${A}.dsa.DSAPublicNumbers()`]: ["DSAPublicNumbers"],
    [`${A}.dsa.DSAParameterNumbers()`]: ["DSAParameterNumbers"],
    [`${A}.dh.DHPrivateNumbers()`]: ["DHPrivateNumbers"],
    [`${A}.dh.DHPublicNumbers()`]: ["DHPublicNumbers"],
    [`${A}.dh.DHParameterNumbers()`]: ["DHParameterNumbers"],
  },
  crypto: [...MAKERS, ...NUMBERS, ...keys.ops, ...LOADERS, ...PKI, ...HPKE, ...SYMMETRIC],
  inert: INERT,
};

/**
 * pyca/cryptography 51: RSA, EC, DSA, DH, Ed25519/Ed448, X25519/X448, ML-KEM, ML-DSA and HPKE keys,
 * PEM/DER/SSH/PKCS#12 loading, numbers construction (`RSAPrivateNumbers` and the EC, DSA and DH
 * equivalents), `public_numbers` / `private_numbers`, certificate `public_bytes`, X.509 and SSH
 * certificate signing, S/MIME. No key size or curve has a
 * default: `rsa.generate_private_key(public_exponent, key_size)`, `dsa.generate_private_key(key_size)`,
 * `dh.generate_parameters(generator, key_size)` and `ec.generate_private_key(curve)` require them.
 */
export function cryptography() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default cryptography;
