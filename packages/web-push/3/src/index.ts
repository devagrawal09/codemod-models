import type { Asset, LibrarySecurity } from "@codemod-models/security-facts-1";

/** A VAPID key pair: ECDSA on P-256 (`createECDH("prime256v1")`). */
const VAPID_KEY: Asset = { family: "ECDSA", algorithm: "ECDSA P-256", parameters: "P-256", key_bits: 256, function: "signature" };
/** The VAPID JWT: ES256, set by the library. */
const ES256: Asset = { family: "ECDSA", algorithm: "ECDSA P-256 with SHA-256", parameters: "P-256", key_bits: 256, function: "signature" };
/** Message encryption (RFC 8291): an ephemeral ECDH P-256 key agreement, then AES-128-GCM. */
const ECDH_P256: Asset = { family: "ECDH", algorithm: "ECDH P-256", parameters: "P-256", key_bits: 256, function: "key_exchange" };

const SENDS = "encrypts the payload (when there is one) with an ephemeral ECDH P-256 key and AES-128-GCM (contentEncoding aes128gcm by default, or aesgcm), and signs the VAPID JWT with ES256 (ECDSA P-256) when VAPID details are set";

const SECURITY: LibrarySecurity = {
  library: {
    name: "web-push",
    ecosystem: "npm",
    modules: [
      "web-push"
    ],
    modeledFor: "3.x"
  },
  crypto: [
    {
      api: "generateVAPIDKeys",
      operation: "keygen",
      algorithm: [{ fixed: VAPID_KEY }],
      note: "a P-256 key pair for VAPID, base64url-encoded"
    },
    {
      api: "setVapidDetails",
      operation: "key-import",
      algorithm: [{ fixed: VAPID_KEY }],
      key: 2,
      note: "stores the VAPID key pair that sendNotification and generateRequestDetails sign with (ES256)"
    },
    {
      api: "getVapidHeaders",
      operation: "jwt-sign",
      function: "signature",
      protocol: "VAPID",
      algorithm: [{ fixed: ES256 }],
      key: 3,
      note: "signs a JWT with alg ES256 set by the library"
    },
    {
      api: "encrypt",
      operation: "encrypt",
      algorithm: [{ fixed: ECDH_P256 }],
      payload: 2,
      note: "ephemeral ECDH P-256 with the subscription's p256dh key, then AES-128-GCM (aes128gcm or aesgcm by the contentEncoding argument)"
    },
    {
      api: "generateRequestDetails",
      operation: "encrypt",
      algorithm: [{ fixed: ECDH_P256 }],
      payload: 1,
      note: SENDS
    },
    {
      api: "sendNotification",
      operation: "encrypt",
      algorithm: [{ fixed: ECDH_P256 }],
      payload: 1,
      note: SENDS
    },
    {
      api: "setGCMAPIKey",
      operation: "other",
      scope: "symmetric",
      note: "a legacy GCM/FCM server key sent as an Authorization header; no cryptography"
    }
  ],
  inert: [
    "WebPushError"
  ]
};

/**
 * web-push. VAPID keys are ECDSA P-256 and the VAPID JWT is ES256 (`generateVAPIDKeys`, `setVapidDetails`,
 * `getVapidHeaders`); a message payload is encrypted with an ephemeral ECDH P-256 key and AES-128-GCM
 * (`encrypt`, `generateRequestDetails`, `sendNotification`). The library fixes every algorithm.
 */
export function webPush() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default webPush;
