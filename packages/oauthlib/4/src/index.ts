import type { Arg, Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string): Arg => ({ arg, option });
const rsa = (algorithm: string): Asset => ({ family: "RSA", algorithm, key_bits: null, function: "signature" });

/**
 * OAuth 1 signature method names (`oauth1/rfc5849/__init__.py:45-65`).
 * RSA methods are RSASSA-PKCS1-v1_5 (`signature.py:613-615`). No post-quantum algorithm.
 */
export const OAUTH1_METHODS: AssetTable = {
  "HMAC-SHA1": "symmetric",
  "HMAC-SHA256": "symmetric",
  "HMAC-SHA512": "symmetric",
  PLAINTEXT: "symmetric",
  "RSA-SHA1": rsa("RSASSA-PKCS1-v1_5 with SHA-1"),
  "RSA-SHA256": rsa("RSASSA-PKCS1-v1_5 with SHA-256"),
  "RSA-SHA512": rsa("RSASSA-PKCS1-v1_5 with SHA-512"),
};

const RS256 = rsa("RSASSA-PKCS1-v1_5 with SHA-256");
const HMAC_SHA1 = "symmetric" as const;
const ABSENT_HMAC = { absent: [p(5, "signature_method")], default: HMAC_SHA1, note: "signature_method defaults to HMAC-SHA1 (rfc5849/__init__.py:96)" };

const rsaSign = (api: string, asset: Asset, note: string): CryptoOp => ({
  api,
  operation: "sign",
  function: "signature",
  protocol: "OAuth1",
  algorithm: [{ fixed: asset }],
  note,
});

const rsaVerify = (api: string, asset: Asset): CryptoOp => ({
  api,
  operation: "verify",
  function: "signature",
  protocol: "OAuth1",
  algorithm: [{ fixed: asset }],
  note: "returns False on a bad signature (signature.py)",
});

const SECURITY: LibrarySecurity = {
  library: { name: "oauthlib", ecosystem: "pypi", modules: ["oauthlib"], modeledFor: "4.x" },
  types: {
    "oauth1.Client()": ["Client"],
    "oauth1.rfc5849.Client()": ["Client"],
    "oauth2.rfc6749.clients.service_application.ServiceApplicationClient()": ["ServiceApplicationClient"],
  },
  crypto: [
    ...["oauth1.Client", "oauth1.rfc5849.Client"].flatMap((api): CryptoOp[] => [
      {
        api,
        operation: "other",
        algorithm: [{ from: p(5, "signature_method"), names: OAUTH1_METHODS }, ABSENT_HMAC],
        note: "records the method sign() uses. rsa_key is only used for RSA-* methods",
      },
      {
        api: `${api}().sign`,
        operation: "sign",
        function: "signature",
        protocol: "OAuth1",
        algorithm: [{ fromMaker: true }, ABSENT_HMAC],
        note: "signs with self.signature_method (rfc5849/__init__.py:264,187)",
      },
      {
        api: `${api}().get_oauth_signature`,
        operation: "sign",
        function: "signature",
        protocol: "OAuth1",
        algorithm: [{ fromMaker: true }, ABSENT_HMAC],
        note: "the method decides; HMAC-SHA1 and PLAINTEXT are not public-key (rfc5849/__init__.py:151)",
      },
    ]),
    rsaSign("oauth1.rfc5849.signature.sign_rsa_sha1", OAUTH1_METHODS["RSA-SHA1"] as Asset, "RSA-SHA1, PKCS#1 v1.5 (signature.py:758)"),
    rsaSign("oauth1.rfc5849.signature.sign_rsa_sha1_with_client", OAUTH1_METHODS["RSA-SHA1"] as Asset, "uses client.rsa_key (signature.py:741)"),
    rsaSign("oauth1.rfc5849.signature.sign_rsa_sha256_with_client", OAUTH1_METHODS["RSA-SHA256"] as Asset, "uses client.rsa_key (signature.py:780)"),
    rsaSign("oauth1.rfc5849.signature.sign_rsa_sha512_with_client", OAUTH1_METHODS["RSA-SHA512"] as Asset, "uses client.rsa_key (signature.py:790)"),
    rsaVerify("oauth1.rfc5849.signature.verify_rsa_sha1", OAUTH1_METHODS["RSA-SHA1"] as Asset),
    rsaVerify("oauth1.rfc5849.signature.verify_rsa_sha256", OAUTH1_METHODS["RSA-SHA256"] as Asset),
    rsaVerify("oauth1.rfc5849.signature.verify_rsa_sha512", OAUTH1_METHODS["RSA-SHA512"] as Asset),
    ...["oauth1.rfc5849.signature.sign_hmac_sha1", "oauth1.rfc5849.signature.sign_hmac_sha1_with_client", "oauth1.rfc5849.signature.sign_hmac_sha256_with_client", "oauth1.rfc5849.signature.sign_hmac_sha512_with_client", "oauth1.rfc5849.signature.sign_plaintext"].map((api): CryptoOp => ({
      api,
      operation: "sign",
      scope: "symmetric",
      protocol: "OAuth1",
      note: "HMAC or PLAINTEXT; not public-key",
    })),
    {
      api: "oauth2.rfc6749.tokens.prepare_mac_header",
      operation: "sign",
      scope: "symmetric",
      algorithm: [{ absent: [p(8, "hash_algorithm")], default: "symmetric", note: "hash_algorithm defaults to hmac-sha-1 (tokens.py:72)" }],
      note: "OAuth 2 MAC token header; not public-key",
    },
    {
      api: "common.generate_signed_token",
      operation: "jwt-sign",
      function: "signature",
      protocol: "JWT",
      algorithm: [{ fixed: RS256 }],
      key: p(0, "private_pem"),
      note: "hardcoded RS256 via PyJWT (common.py:212). No algorithm argument",
    },
    {
      api: "common.verify_signed_token",
      operation: "jwt-verify",
      function: "signature",
      protocol: "JWT",
      algorithm: [{ fixed: RS256 }],
      key: p(0, "public_pem"),
      note: "algorithms=['RS256'] only (common.py:221)",
    },
    {
      api: "oauth2.rfc6749.clients.service_application.ServiceApplicationClient().prepare_request_body",
      operation: "jwt-sign",
      function: "signature",
      protocol: "JWT",
      algorithm: [{ fixed: RS256 }],
      key: p(0, "private_key"),
      note: "JWT bearer assertion is hardcoded RS256 (service_application.py:179). No algorithm argument",
    },
  ],
  guards: [
    { api: "common.verify_signed_token", as: "check", proves: "authentication", note: "jwt.decode raises on a bad signature" },
    { api: "oauth1.rfc5849.signature.verify_rsa_sha1", as: "check", proves: "authentication", note: "returns False on a bad signature" },
    { api: "oauth1.rfc5849.signature.verify_rsa_sha256", as: "check", proves: "authentication" },
    { api: "oauth1.rfc5849.signature.verify_rsa_sha512", as: "check", proves: "authentication" },
  ],
  inert: ["oauth1", "oauth2", "openid", "common", "signals", "uri_validate"],
};

/**
 * oauthlib 4 (`import oauthlib`). `Client()` signs OAuth 1 with **HMAC-SHA1** unless
 * `signature_method` is passed. RSA-SHA1/256/512 are PKCS#1 v1.5 and only run when that
 * method is chosen. `generate_signed_token`, `verify_signed_token` and
 * `ServiceApplicationClient.prepare_request_body` are hardcoded **RS256**. No key
 * generation and no post-quantum algorithm.
 */
export function oauthlib() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default oauthlib;
