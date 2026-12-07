const registry = {
  jwks: {
    keys: [
      { kty: "RSA", n: "AIAAAQ", e: "AQAB", alg: "PS256", d: "PRIVATE_VAL_SENTINEL" },
      { kty: "EC", crv: "P-256", x: "PUBLIC_X_SENTINEL_00", y: "PUBLIC_Y_SENTINEL_00", use: "sig" },
      { "kty": "EC", "crv": "P-521", "x": "AA", "y": "AQ", "use": "enc" },
      { kty: "OKP", crv: "Ed25519", x: "AQ", alg: "EdDSA" },
      { kty: "OKP", crv: "X448", x: "AQ", use: "enc" },
    ],
  },
};
export default { issuer: "https://example.test", ...registry };

// Documentation only: { kty: "RSA", n: "AQ", e: "AQAB" }
export const doc = '{ "kty": "EC", "crv": "P-256", "x": "AQ", "y": "AA" }';
export const labels = { keys: [{ kty: "RSA" }, { kty: "EC", crv: "P-256" }] };
export const symmetric = { kty: "oct", k: "AQ", alg: "HS256" };
export const remote = { kty: "OKP", crv: "Ed25519", x: process.env.X };
export const ambiguous = { kty: "RSA", n: "AQ", e: "AQAB", ...remote };
export const fake = { kty: "RSA", n: 1, e: 65537 };
export const notAPublicKey = { kty: "EC", crv: "P-256", x: "AQ", d: "AA" };
