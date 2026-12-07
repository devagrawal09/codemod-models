import type { Asset, AssetTable, ConfigSwitch, CryptoOp, LibrarySecurity, RustCrate } from "@codemod-models/security-facts-1";

const signature = (family: string, algorithm: string, key_bits: number | null = null, parameters?: string): Asset =>
  ({ function: "signature", family, algorithm, key_bits, ...(parameters ? { parameters } : {}) });

const RSA = signature("RSA", "RSA");
const EC = signature("ECDSA", "ECDSA");
const ED = signature("EdDSA", "Ed25519", 256, "Ed25519");
const hmac = (hash: string): Asset => ({ function: "other", family: "HMAC", algorithm: `HMAC with SHA-${hash}`, key_bits: null });
const ALGORITHM: AssetTable = {
  RS256: signature("RSA", "RSASSA-PKCS1-v1_5 with SHA-256"),
  RS384: signature("RSA", "RSASSA-PKCS1-v1_5 with SHA-384"),
  RS512: signature("RSA", "RSASSA-PKCS1-v1_5 with SHA-512"),
  PS256: signature("RSA", "RSASSA-PSS with SHA-256"),
  PS384: signature("RSA", "RSASSA-PSS with SHA-384"),
  PS512: signature("RSA", "RSASSA-PSS with SHA-512"),
  ES256: signature("ECDSA", "ECDSA P-256 with SHA-256", 256, "P-256"),
  ES384: signature("ECDSA", "ECDSA P-384 with SHA-384", 384, "P-384"),
  EdDSA: ED,
  HS256: "symmetric",
  HS384: "symmetric",
  HS512: "symmetric",
};

const RUST: RustCrate = {
  crate: "jsonwebtoken",
  versions: "^11.1.0",
  kind: "jwt",
  note: "The JWT header and allowed algorithms select the signature algorithm; a JWK can also contain a symmetric key",
  notPublicKey: "(^|::)(dangerous|get_current_timestamp|errors|jwk|signature)(::|$)",
  constants: [
    ...Object.entries(ALGORITHM).map(([name, asset]) => ({
      pattern: `Algorithm::${name}\\b`,
      asset: asset === "symmetric" ? hmac(name.slice(2)) : asset,
    })),
    { pattern: "(^|::)from_rsa_(pem|der|components|raw_components)\\b", asset: RSA },
    { pattern: "(^|::)from_ec_(pem|der|components)\\b", asset: EC },
    { pattern: "(^|::)from_ed_(pem|der|components)\\b", asset: ED },
    { pattern: "(^|::)from_(base64_|urlsafe_base64_)?secret\\b|Header::default\\b|Validation::default\\b", asset: hmac("256") },
  ],
};

const crypto = (api: string, operation: CryptoOp["operation"], options: Partial<CryptoOp> = {}): CryptoOp =>
  ({ api, operation, function: "signature", protocol: "JWT", ...options });

function keyImports(type: "EncodingKey" | "DecodingKey"): CryptoOp[] {
  const fixed = (family: Asset, methods: string[]) =>
    methods.map((method) => crypto(`${type}::${method}`, "key-import", { algorithm: [{ fixed: family }] }));
  const decoding = type === "DecodingKey";
  return [
    ...fixed(RSA, ["from_rsa_pem", "from_rsa_der", ...(decoding ? ["from_rsa_components", "from_rsa_raw_components"] : [])]),
    ...fixed(EC, ["from_ec_pem", "from_ec_der", ...(decoding ? ["from_ec_components"] : [])]),
    ...fixed(ED, ["from_ed_pem", "from_ed_der", ...(decoding ? ["from_ed_components"] : [])]),
    ...["from_secret", "from_base64_secret", ...(!decoding ? ["from_urlsafe_base64_secret"] : [])].map((method) =>
      crypto(`${type}::${method}`, "key-import", { function: "other", scope: "symmetric" })),
  ];
}

const CRYPTO: CryptoOp[] = [
  crypto("encode", "jwt-sign", { algorithm: [{ from: 0, names: ALGORITHM }, { fromKey: true }], key: 2, payload: 1 }),
  crypto("decode", "jwt-verify", {
    algorithm: [{ from: 2, names: ALGORITHM, list: true }, { fromKey: true }],
    key: 1,
    note: "Checks the header algorithm against Validation.algorithms, verifies the signature, then validates the claims (11.1.0 src/decoding.rs:270–288)",
  }),
  crypto("decode_header", "other", {
    function: "other",
    note: "Parses the header only; does not validate claims or check the signature (11.1.0 src/decoding.rs:322–337)",
  }),
  crypto("DecodingKey::from_jwk", "key-import", {
    key: 0,
    algorithm: [{ fromKey: true }],
    note: "Imports RSA, EC, OKP or symmetric key material according to the JWK; no fixed family or signature check (11.1.0 src/decoding.rs:212–230)",
  }),
  crypto("Header::new", "other", { algorithm: [{ from: 0, names: ALGORITHM }] }),
  crypto("Validation::new", "other", { algorithm: [{ from: 0, names: ALGORITHM }] }),
  crypto("Validation::new_for_family", "other"),
  crypto("crypto::sign", "sign", { algorithm: [{ from: 2, names: ALGORITHM }], key: 1, payload: 0 }),
  crypto("crypto::verify", "verify", { algorithm: [{ from: 3, names: ALGORITHM }], key: 2 }),
  ...keyImports("EncodingKey"),
  ...keyImports("DecodingKey"),
];

const SWITCHES: ConfigSwitch[] = ["dangerous::insecure_decode", "dangerous::insecure_decode_claims"].map((api) => ({
  api, arg: 0, concern: "jwt-verify", unsafe: "absent",
  note: "Every call decodes without validating the claims or verifying the signature",
}));

/** The Rust crate's JWT facts, verified against jsonwebtoken 11.1.0. */
export function jsonwebtokenCrate() {
  return {
    security: (): LibrarySecurity[] => [{
      library: { name: "jsonwebtoken", ecosystem: "crates", modules: ["jsonwebtoken"], modeledFor: "11.1.x" },
      rust: RUST, crypto: CRYPTO, switches: SWITCHES,
    }],
  };
}

export default jsonwebtokenCrate;
