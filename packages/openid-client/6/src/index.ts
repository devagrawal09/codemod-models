import type { CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const ID_TOKEN_ALG =
  "no `id_token_signed_response_alg` literal in the client metadata: checkSigningAlgorithm uses the client alg, else the issuer's `id_token_signing_alg_values_supported`, else RS256 (oauth4webapi 3.8.9 build/index.js:1395,2028-2063). RS256 is not the value when the issuer advertises a list, so it is not a rule. The issuer's JWKS keys decide the key. A back-channel ID token's signature is checked only after `enableNonRepudiationChecks` (openid-client build/index.js:711,767-781); supported JWS algorithms are PS/RS/ES 256/384/512, Ed25519/EdDSA and ML-DSA-44/65/87 (oauth4webapi build/index.js:1681-1700)";

const ISSUER_KEYS = "the issuer's JWKS (`jwks_uri`) keys and the response's `alg` decide; checked against the client's `*_signed_response_alg` or the issuer's advertised list, else RS256 (oauth4webapi build/index.js:1395,1590,1867,2028-2063)";

const verifies = (api: string, why: string): CryptoOp => ({ api, operation: "jwt-verify", function: "signature", protocol: "OIDC", note: `${why}; ${ISSUER_KEYS}` });

const config = (api: string, arg: number): CryptoOp => ({
  api,
  operation: "jwt-verify",
  function: "signature",
  protocol: "OIDC",
  algorithm: [{ from: { arg, option: "id_token_signed_response_alg" }, names: "jwa" }],
  note: ID_TOKEN_ALG,
});

const KEY_TO_JWS = "the key decides the JWS `alg`: RSA-PSS -> PS*, RSASSA-PKCS1-v1_5 -> RS*, ECDSA -> ES256/384/512 by curve, Ed25519, ML-DSA-44/65/87 (oauth4webapi build/index.js:367-425)";

const SECURITY: LibrarySecurity = {
  library: {
    name: "openid-client",
    ecosystem: "npm",
    modules: ["openid-client"],
    modeledFor: "6.x",
  },
  crypto: [
    config("discovery", 2),
    config("Configuration", 2),
    config("dynamicClientRegistration", 1),
    verifies("enableNonRepudiationChecks", "turns on JWS signature checks of ID tokens and JWT UserInfo/Introspection responses"),
    verifies("implicitAuthentication", "a front-channel ID token: its signature is always checked"),
    verifies("useIdTokenResponseType", "front-channel ID tokens (implicit `id_token` response type), checked by `implicitAuthentication`"),
    verifies("useCodeIdTokenResponseType", "hybrid `code id_token` responses: the front-channel ID token's signature is checked"),
    verifies("enableDetachedSignatureResponseChecks", "the hybrid ID token as a detached signature (FAPI): its signature is checked"),
    verifies("useJwtResponseMode", "JARM: signed authorization responses (`authorization_signed_response_alg`, default RS256)"),
    {
      api: "PrivateKeyJwt",
      operation: "jwt-sign",
      function: "signature",
      protocol: "OAuth private_key_jwt",
      algorithm: [{ fromKey: true }],
      key: 0,
      note: `client authentication assertions signed with this key at each token request; ${KEY_TO_JWS}`,
    },
    {
      api: "randomDPoPKeyPair",
      operation: "keygen",
      function: "signature",
      protocol: "DPoP",
      algorithm: [
        { from: 0, names: "jwa" },
        {
          absent: [0],
          default: { family: "ECDSA", algorithm: "ECDSA P-256 with SHA-256", parameters: "P-256", key_bits: 256, function: "signature" },
          note: "no alg argument: randomDPoPKeyPair makes an ES256 key (build/index.js:166-172)",
        },
      ],
      keySize: { arg: 1, option: "modulusLength" },
      note: "a passed alg that is not a literal is not ES256. RS*/PS* keys default to modulusLength 2048 (oauth4webapi build/index.js:2212-2224). The ID token default is not one value (the issuer's list, else RS256) and is not a rule",
    },
    {
      api: "getDPoPHandle",
      operation: "sign",
      function: "signature",
      protocol: "DPoP",
      algorithm: [{ fromKey: true }],
      key: 1,
      note: `DPoP proofs signed with this key pair; ${KEY_TO_JWS}`,
    },
    {
      api: "buildAuthorizationUrlWithJAR",
      operation: "jwt-sign",
      function: "signature",
      protocol: "JAR",
      algorithm: [{ fromKey: true }],
      key: 2,
      note: `a signed request object; ${KEY_TO_JWS}`,
    },
    {
      api: "enableDecryptingResponses",
      operation: "decrypt",
      function: "public_key_encryption",
      protocol: "JWE",
      algorithm: [{ fromKey: true }],
      key: 2,
      note: "the decryption keys decide: RSA-OAEP(-256/384/512), or ECDH-ES(+A128/192/256KW) with a P-256 or X25519 key (build/index.js:313-399)",
    },
    { api: "ClientSecretJwt", operation: "other", scope: "symmetric", note: "client assertion signed HS256 with the client secret (oauth4webapi build/index.js:511-517)" },
    { api: "calculatePKCECodeChallenge", operation: "other", scope: "symmetric", note: "SHA-256 of the PKCE verifier" },
    ...["randomPKCECodeVerifier", "randomNonce", "randomState"].map((api): CryptoOp => ({ api, operation: "other", scope: "symmetric", note: "random value" })),
  ],
  inert: [
    "ClientSecretPost",
    "ClientSecretBasic",
    "None",
    "TlsClientAuth",
    "authorizationCodeGrant",
    "refreshTokenGrant",
    "clientCredentialsGrant",
    "genericGrantRequest",
    "pollDeviceAuthorizationGrant",
    "pollBackchannelAuthenticationGrant",
    "initiateDeviceAuthorization",
    "initiateBackchannelAuthentication",
    "fetchUserInfo",
    "tokenIntrospection",
    "tokenRevocation",
    "fetchProtectedResource",
    "buildAuthorizationUrl",
    "buildAuthorizationUrlWithPAR",
    "buildEndSessionUrl",
    "allowInsecureRequests",
    "setJwksCache",
    "getJwksCache",
    "getDecryptedResponses",
    "Configuration().serverMetadata",
    "Configuration().clientMetadata",
    "ClientError",
  ],
};

const PASSPORT: LibrarySecurity = {
  library: {
    name: "openid-client",
    ecosystem: "npm",
    modules: ["openid-client/passport"],
    modeledFor: "6.x",
  },
  inert: ["Strategy"],
};

/**
 * openid-client 6 (the functional API over oauth4webapi). `discovery(server, clientId, metadata)` and
 * `new Configuration(...)` set the expected ID token `alg` (`id_token_signed_response_alg`, else the issuer's list,
 * else RS256); `PrivateKeyJwt(key)`, `getDPoPHandle(config, keyPair)` and `buildAuthorizationUrlWithJAR` sign with
 * the key given; `randomDPoPKeyPair(alg)` makes an ES256 key by default.
 */
export function openidClient() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY, PASSPORT],
  };
}

export default openidClient;
