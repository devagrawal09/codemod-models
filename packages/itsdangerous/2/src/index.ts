import type { CryptoOp, GuardApi, LibrarySecurity } from "@codemod-models/security-facts-1";

/** The signing classes (itsdangerous/__init__.py:14-21); each signs with HMAC (SHA-1 unless `digest_method`). */
const CLASSES = ["Signer","TimestampSigner","Serializer","TimedSerializer","URLSafeSerializer","URLSafeTimedSerializer"];
const SIGNERS = ["Signer", "TimestampSigner"];

const symmetric = (api: string): CryptoOp => ({ api, operation: "other", scope: "symmetric", note: "HMAC with the secret key (SHA-1 by default, signer.py:40-60): outside a public-key inventory" });
const check = (api: string): GuardApi => ({ api, as: "check", proves: "authentication", note: "raises BadSignature (or SignatureExpired past max_age) on a token the secret did not sign" });

const SECURITY: LibrarySecurity = {
  library: { name: "itsdangerous", ecosystem: "pypi", modules: ["itsdangerous"], modeledFor: "2.x" },
  types: Object.fromEntries(CLASSES.map((c) => [`${c}()`, [c]])),
  none: "HMAC-signed tokens with a shared secret: no public-key operation",
  crypto: CLASSES.flatMap((c) => [c, `${c}().${SIGNERS.includes(c) ? "sign" : "dumps"}`, `${c}().${SIGNERS.includes(c) ? "unsign" : "loads"}`]).map(symmetric),
  guards: CLASSES.map((c) => check(`${c}().${SIGNERS.includes(c) ? "unsign" : "loads"}`)),
  inert: ["base64_encode", "base64_decode", "want_bytes", "BadData", "BadHeader", "BadPayload", "BadSignature", "BadTimeSignature", "SignatureExpired", "HMACAlgorithm", "NoneAlgorithm"],
};

/**
 * itsdangerous 2. `Signer`, `TimestampSigner` and the serializers sign data with an HMAC of a shared
 * secret (SHA-1 unless `digest_method` is given). `unsign` and `loads` raise on a bad or expired
 * signature. Nothing here is public-key cryptography.
 */
export function itsdangerous() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default itsdangerous;
