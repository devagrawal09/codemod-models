import type { CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const KEY_TO_JWS = "the key decides the JWS alg: RSA-PSS -> PS*, RSASSA-PKCS1-v1_5 -> RS*, ECDSA -> ES256/384/512 by curve, Ed25519, ML-DSA-44/65/87 (build/index.js:407-419)";
const ID_TOKEN = "no `id_token_signed_response_alg` on the client and no issuer `id_token_signing_alg_values_supported`: the check falls back to RS256 (build/index.js:1394-1395, 2028-2062). Otherwise the client alg, else the issuer list, must match the token header. Supported JWS algs: PS/RS/ES 256/384/512, Ed25519/EdDSA, ML-DSA-44/65/87 (build/index.js:1681-1700)";

const verifies = (api: string): CryptoOp => ({
  api,
  operation: "jwt-verify",
  function: "signature",
  protocol: "OIDC",
  note: ID_TOKEN,
});

const SECURITY: LibrarySecurity = {
  library: {
    name: "oauth4webapi",
    ecosystem: "npm",
    modules: ["oauth4webapi"],
    modeledFor: "3.x",
  },
  crypto: [
    verifies("processUserInfoResponse"),
    verifies("processRefreshTokenResponse"),
    verifies("processAuthorizationCodeResponse"),
    verifies("processGenericTokenEndpointResponse"),
    verifies("processClientCredentialsResponse"),
    verifies("processIntrospectionResponse"),
    verifies("validateJwtAuthResponse"),
    verifies("validateDetachedSignatureResponse"),
    verifies("validateCodeIdTokenResponse"),
    verifies("validateJwtAccessToken"),
    verifies("processDeviceCodeResponse"),
    verifies("processBackchannelAuthenticationGrantResponse"),
    {
      api: "generateKeyPair",
      operation: "keygen",
      function: "signature",
      algorithm: [{ from: 0, names: "jwa" }],
      keySize: { arg: 1, option: "modulusLength" },
      note: "alg is required (build/index.js:2212-2213); there is no default algorithm. RS*/PS* keys default to modulusLength 2048 and public exponent 65537 when modulusLength is absent (build/index.js:2215-2218)",
    },
    {
      api: "PrivateKeyJwt",
      operation: "jwt-sign",
      function: "signature",
      protocol: "OAuth private_key_jwt",
      algorithm: [{ fromKey: true }],
      key: 0,
      note: `client assertion signed with this key; ${KEY_TO_JWS}`,
    },
    {
      api: "issueRequestObject",
      operation: "jwt-sign",
      function: "signature",
      protocol: "JAR",
      algorithm: [{ fromKey: true }],
      key: 3,
      note: KEY_TO_JWS,
    },
    {
      api: "DPoP",
      operation: "sign",
      function: "signature",
      protocol: "DPoP",
      algorithm: [{ fromKey: true }],
      key: 1,
      note: KEY_TO_JWS,
    },
    { api: "ClientSecretJwt", operation: "other", scope: "symmetric", note: "client assertion signed HS256 with the client secret (build/index.js:511-517)" },
    { api: "calculatePKCECodeChallenge", operation: "other", scope: "symmetric", note: "SHA-256 of the PKCE verifier" },
    ...["generateRandomCodeVerifier", "generateRandomState", "generateRandomNonce"].map((api): CryptoOp => ({ api, operation: "other", scope: "symmetric", note: "random value" })),
  ],
  inert: [
    "ClientSecretPost",
    "ClientSecretBasic",
    "None",
    "TlsClientAuth",
    "discoveryRequest",
    "processDiscoveryResponse",
    "authorizationCodeGrantRequest",
    "refreshTokenGrantRequest",
    "clientCredentialsGrantRequest",
    "revocationRequest",
    "introspectionRequest",
    "userInfoRequest",
    "protectedResourceRequest",
    "validateAuthResponse",
  ],
};

/**
 * oauth4webapi 3. JWS sign and verify. ID token checks fall back to RS256 when neither the client nor the
 * issuer names an alg. `generateKeyPair(alg)` has no default alg; RSA keys default to 2048 bits.
 */
export function oauth4webapi() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default oauth4webapi;
