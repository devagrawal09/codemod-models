import type { Arg, Asset, CryptoOp, GuardApi, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string | string[]): Arg => ({ arg, option });
const RS256: Asset = { family: "RSA", algorithm: "RSASSA-PKCS1-v1_5 with SHA-256", key_bits: null, function: "signature" };
const ES256: Asset = { family: "ECDSA", algorithm: "ECDSA P-256 with SHA-256", parameters: "P-256", key_bits: 256, function: "signature" };
const ECDSA: Asset = { family: "ECDSA", algorithm: "ECDSA (ES256 on P-256, ES384 on P-384)", key_bits: null, function: "signature" };

/**
 * Api paths are dotted from `google` without it (the namespace both modules share):
 * `from google.auth import crypt; crypt.RSASigner.from_string(pem)` is `auth.crypt.RSASigner.from_string`.
 */
const C = "auth.crypt";

/** Signer and verifier classes and how each is made (auth/crypt/rsa.py, es.py, es256.py, base.py). */
const RSA_SIGNERS = [`${C}.RSASigner`, `${C}.rsa.RSASigner`];
const RSA_VERIFIERS = [`${C}.RSAVerifier`, `${C}.rsa.RSAVerifier`];
const ES_SIGNERS = [`${C}.EsSigner`, `${C}.es.EsSigner`, `${C}.ES256Signer`, `${C}.es256.ES256Signer`];
const ES_VERIFIERS = [`${C}.EsVerifier`, `${C}.es.EsVerifier`, `${C}.ES256Verifier`, `${C}.es256.ES256Verifier`];
const SIGNER_MAKERS = ["", ".from_string", ".from_service_account_info", ".from_service_account_file"];
const VERIFIER_MAKERS = ["", ".from_string"];

const signerOps = (classes: string[], makers: string[], asset: Asset, operation: "sign" | "verify", note: string): CryptoOp[] =>
  classes.flatMap((cls) =>
    makers.flatMap((maker): CryptoOp[] => [
      { api: `${cls}${maker}`, operation: "key-import", function: "signature", algorithm: [{ fixed: asset }], note },
      { api: `${cls}${maker}().${operation}`, operation, function: "signature", algorithm: [{ fromMaker: true }, { fixed: asset }], payload: p(0, "message"), note },
    ]),
  );

/** Credentials that sign with a service account's key: the key file decides (RSA unless a GDCH account). */
const SA = ["oauth2.service_account.Credentials", "oauth2.service_account.IDTokenCredentials", "auth.jwt.Credentials", "auth.jwt.OnDemandCredentials"];
const SA_NOTE = "a service-account key from JSON: RSA (RSASigner) by Google's key format; the key file decides the size (auth/_service_account_info.py:23-60)";

/** Credentials whose `sign_bytes` calls the IAM signBlob API: the key is Google-managed. */
const IAM = ["auth.impersonated_credentials.Credentials", "auth.compute_engine.IDTokenCredentials", "auth.compute_engine.credentials.IDTokenCredentials"];

const VERIFY_TOKENS = ["verify_token", "verify_oauth2_token", "verify_firebase_token"].map((name) => `oauth2.id_token.${name}`);

const SECURITY: LibrarySecurity = {
  library: { name: "google-auth", ecosystem: "pypi", modules: ["google.auth", "google.oauth2"], modeledFor: "2.x" },
  types: {
    [`${C}.RSASigner()`]: ["RSASigner"],
    [`${C}.RSAVerifier()`]: ["RSAVerifier"],
    [`${C}.EsSigner()`]: ["EsSigner", "ES256Signer"],
    [`${C}.EsVerifier()`]: ["EsVerifier", "ES256Verifier"],
    "oauth2.service_account.Credentials()": ["Credentials"],
  },
  crypto: [
    ...signerOps(RSA_SIGNERS, SIGNER_MAKERS, RS256, "sign", "RS256: PKCS#1 v1.5 with SHA-256 (auth/crypt/_cryptography_rsa.py:33-34,111); the key decides the size"),
    ...signerOps(RSA_VERIFIERS, VERIFIER_MAKERS, RS256, "verify", "RS256: PKCS#1 v1.5 with SHA-256 (auth/crypt/_cryptography_rsa.py:53)"),
    ...signerOps(ES_SIGNERS, SIGNER_MAKERS, ECDSA, "sign", "ES384 on a P-384 key, else ES256 (auth/crypt/es.py:59-68): the key's curve decides"),
    ...signerOps(ES_VERIFIERS, VERIFIER_MAKERS, ECDSA, "verify", "ES384 on a P-384 key, else ES256 (auth/crypt/es.py:59-68): the key's curve decides"),
    {
      api: `${C}.verify_signature`,
      operation: "verify",
      function: "signature",
      algorithm: [{ absent: [p(3, "verifier_cls")], default: RS256, note: "verifier_cls defaults to RSAVerifier (auth/crypt/__init__.py:56)" }, { fromKey: true }],
      key: p(2, "certs"),
      payload: p(0, "message"),
      note: "verifier_cls picks RSA or ECDSA; the certificates decide the size",
    },
    {
      api: "auth.jwt.encode",
      operation: "jwt-sign",
      function: "signature",
      protocol: "JWT",
      algorithm: [{ fromKey: true }],
      key: p(0, "signer"),
      payload: p(1, "payload"),
      note: "the signer decides: an EsSigner sets its ES256/ES384, any other signer RS256 (auth/jwt.py:100-104)",
    },
    {
      api: "auth.jwt.decode",
      operation: "jwt-verify",
      function: "signature",
      protocol: "JWT",
      note: "the token's alg header picks RS256, ES256 or ES384 among the certificates passed in (auth/jwt.py:70-75,264-280)",
    },
    ...VERIFY_TOKENS.map((api): CryptoOp => ({ api, operation: "jwt-verify", function: "signature", protocol: "OIDC", note: "Google's (or Firebase's) published certificates and the token's alg decide (oauth2/id_token.py:70-80)" })),
    ...SA.flatMap((cls) => ["from_service_account_info", "from_service_account_file"].map((m): CryptoOp => ({ api: `${cls}.${m}`, operation: "key-import", function: "signature", algorithm: [{ protocol: RS256, why: "Google service-account keys sign RS256 assertions (RSASigner from the key file)" }], note: SA_NOTE }))),
    ...SA.flatMap((cls) => [`${cls}()`, `${cls}.from_service_account_info()`, `${cls}.from_service_account_file()`].map((r): CryptoOp => ({ api: `${r}.sign_bytes`, operation: "sign", function: "signature", algorithm: [{ protocol: RS256, why: "the service account's RSA key, RS256" }], payload: p(0, "message"), note: SA_NOTE }))),
    ...["oauth2.gdch_credentials.ServiceAccountCredentials.from_service_account_info", "oauth2.gdch_credentials.ServiceAccountCredentials.from_service_account_file"].map((api): CryptoOp => ({ api, operation: "key-import", function: "signature", algorithm: [{ protocol: ES256, why: "GDCH service-account keys are EC P-256 (EsSigner, use_rsa_signer=False)" }] })),
    ...IAM.map((cls): CryptoOp => ({ api: `${cls}().sign_bytes`, operation: "sign", function: "signature", algorithm: [{ protocol: RS256, why: "the IAM signBlob API signs with the Google-managed service-account key (RSA)" }], payload: p(0, "message"), managed: "Google IAM signBlob: the service account's key is held by Google" })),
    { api: "auth.iam.Signer().sign", operation: "sign", function: "signature", algorithm: [{ protocol: RS256, why: "the IAM signBlob API signs with the Google-managed service-account key (RSA)" }], payload: p(0, "message"), managed: "Google IAM signBlob: the service account's key is held by Google" },
  ],
  guards: VERIFY_TOKENS.map((api): GuardApi => ({ api, as: "check", proves: "authentication", note: "raises on a bad signature, an expired token, a wrong audience or (oauth2) a non-Google issuer" })).concat([{ api: "auth.jwt.decode", as: "check", proves: "authentication", note: "raises on a bad signature or expired token while verify=True" }]),
  switches: [{ api: "auth.jwt.decode", arg: p(2, "verify"), concern: "jwt-verify", unsafe: [false], note: "verify=False returns the payload unchecked (auth/jwt.py:262-263)" }],
  inert: ["auth.default", "auth.exceptions", "auth.transport", "auth.credentials", "auth.jwt.decode_header", "oauth2.id_token.fetch_id_token", "oauth2.id_token.fetch_id_token_credentials", "oauth2.credentials"],
};

/**
 * google-auth 2 (`google.auth`, `google.oauth2`). `crypt.RSASigner`/`RSAVerifier` are RS256,
 * `crypt.EsSigner`/`EsVerifier` ES256 or ES384 by the key's curve. `jwt.encode(signer, payload)`
 * takes the signer's algorithm. `id_token.verify_*_token` and `jwt.decode` verify (and raise);
 * `jwt.decode(token, verify=False)` does not. Service-account credentials sign RS256 with the key
 * file; impersonated and compute-engine credentials sign through IAM with a Google-held key.
 */
export function googleAuth() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default googleAuth;
