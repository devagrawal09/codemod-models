import type { Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const KEY_TO_JWS = "the key decides the JWS alg: RSA-PSS -> PS*, RSASSA-PKCS1-v1_5 -> RS*, ECDSA -> ES256/384/512 by curve, Ed25519, ML-DSA-44/65/87 (build/index.js:407-419)";
const ID_TOKEN = "ID token header policy: client id_token_signed_response_alg, else issuer id_token_signing_alg_values_supported, else RS256 (build/index.js:1394-1395,2028-2062)";
const ED: Asset = { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature" };
const SIGNING_NAMES: AssetTable = { Ed25519: ED, EdDSA: ED };
for (const [hash, curve] of [[256, 256], [384, 384], [512, 521]]) {
  SIGNING_NAMES[`RS${hash}`] = { family: "RSA", algorithm: `RSASSA-PKCS1-v1_5 with SHA-${hash}`, key_bits: null, function: "signature" };
  SIGNING_NAMES[`PS${hash}`] = { family: "RSA", algorithm: `RSASSA-PSS with SHA-${hash}`, key_bits: null, function: "signature" };
  SIGNING_NAMES[`ES${hash}`] = { family: "ECDSA", algorithm: `ECDSA P-${curve} with SHA-${hash}`, parameters: `P-${curve}`, key_bits: curve, function: "signature" };
}
for (const variant of ["ML-DSA-44", "ML-DSA-65", "ML-DSA-87"]) {
  SIGNING_NAMES[variant] = { family: "ML-DSA", algorithm: variant, key_bits: null, function: "signature" };
}

const verifies = (api: string, protocol: string, note: string): CryptoOp => ({
  api,
  operation: "jwt-verify",
  function: "signature",
  protocol,
  note,
});

const claimsOnly = (api: string, note: string): CryptoOp => ({
  api,
  operation: "other",
  scope: "symmetric",
  note: `${note}. Checks JWT headers/claims if present, not the signature; validateApplicationLevelSignature is separate.`,
});

const SECURITY: LibrarySecurity = {
  library: {
    name: "oauth4webapi",
    ecosystem: "npm",
    modules: ["oauth4webapi"],
    modeledFor: "3.x",
  },
  crypto: [
    claimsOnly("processUserInfoResponse", "JWT UserInfo requires the configured client or issuer signing algorithm policy; there is no fallback"),
    claimsOnly("processIntrospectionResponse", "JWT introspection header policy uses client or issuer metadata, else RS256"),
    ...[
      "processRefreshTokenResponse", "processAuthorizationCodeResponse", "processGenericTokenEndpointResponse",
      "processClientCredentialsResponse", "processDeviceCodeResponse", "processBackchannelAuthenticationGrantResponse",
    ].map((api) => claimsOnly(api, ID_TOKEN)),
    verifies("validateApplicationLevelSignature", "JWT", "verifies the saved JWT response against the issuer JWKS; rejects HS*, no separate default (build/index.js:1208-1220)"),
    verifies("validateJwtAuthResponse", "JARM", "client authorization_signed_response_alg, else issuer authorization_signing_alg_values_supported, else RS256 (build/index.js:1854-1874)"),
    verifies("validateDetachedSignatureResponse", "OIDC", ID_TOKEN),
    verifies("validateCodeIdTokenResponse", "OIDC", ID_TOKEN),
    {
      ...verifies("validateJwtAccessToken", "JWT", "options.signingAlgorithms or the supported asymmetric algorithms; no RS256-only default (build/index.js:2348-2380)"),
      algorithm: [{ from: { arg: 3, option: "signingAlgorithms" }, names: SIGNING_NAMES, list: true }],
    },
    {
      api: "generateKeyPair",
      operation: "keygen",
      function: "signature",
      algorithm: [
        { from: 0, names: SIGNING_NAMES },
        { absent: [{ arg: 1, option: "modulusLength" }], default: { family: "RSA", algorithm: "RSA", key_bits: 2048, function: "signature" }, note: "RSA modulusLength defaults to 2048" },
      ],
      keySize: { arg: 1, option: "modulusLength" },
      note: "alg is required (build/index.js:2212-2213); there is no default algorithm. RS*/PS* keys default to modulusLength 2048 and public exponent 65537 when modulusLength is absent (build/index.js:2215-2218)",
    },
    {
      api: "PrivateKeyJwt",
      operation: "other",
      function: "signature",
      protocol: "OAuth private_key_jwt",
      algorithm: [{ fromKey: true }],
      key: 0,
      note: `returns a client authentication callback; the callback signs the assertion when invoked. ${KEY_TO_JWS}`,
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
      operation: "other",
      function: "signature",
      protocol: "DPoP",
      algorithm: [{ fromKey: true }],
      key: { arg: 1, option: "privateKey" },
      note: `returns a DPoP handle; proof signing happens when requests use the handle. ${KEY_TO_JWS}`,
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
