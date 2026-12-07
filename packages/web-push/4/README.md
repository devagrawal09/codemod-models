# @codemod-models/web-push-4

web-push: VAPID keys are ECDSA P-256 and the VAPID JWT ES256; payloads are encrypted with ephemeral ECDH P-256 and AES-128-GCM. The library fixes every algorithm.

`webPush().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `generateVAPIDKeys` (keygen, ECDSA P-256: `crypto.createECDH("prime256v1")`, `src/vapid-helper.js:38-64`), `setVapidDetails` (key-import of the VAPID key pair, `src/web-push-lib.js:48-63`), `getVapidHeaders` (jwt-sign, protocol VAPID, ES256: the header is `{ typ: "JWT", alg: "ES256" }`, `src/vapid-helper.js:223-238`), `encrypt` (encrypt, ECDH P-256 with an ephemeral `createECDH("prime256v1")` key, then http_ece AES-128-GCM, `src/encryption-helper.js:38-49`), `generateRequestDetails` and `sendNotification` (encrypt, ECDH P-256: they call `encrypt` for a payload, `src/web-push-lib.js:238-239`, and `getVapidHeaders` when VAPID details are set, `:273-281`).
- **One operation per API**: `generateRequestDetails` and `sendNotification` are recorded as the payload encryption (ECDH P-256); the ES256 VAPID signature they also make is in the note, and the key it uses is recorded where `setVapidDetails` or `generateVAPIDKeys` is called. Both are P-256.
- **Defaults**: `contentEncoding` is `aes128gcm` unless `options.contentEncoding` is `aesgcm` (`src/web-push-lib.js:106,166-170`; README "contentEncoding ... 'aes128gcm', by default"); both use ECDH P-256 and AES-128-GCM. The VAPID JWT expires after 12 hours by default (`src/vapid-helper.js:12,217-221`). Neither changes an algorithm or a key size; there is no option for another curve or algorithm.
- **Out of scope**: `setGCMAPIKey` (a legacy GCM/FCM server key sent as `Authorization: key=...`, `src/web-push-lib.js:266,292`). **Inert**: `WebPushError`.
- 4 is the latest major and ESM-only (`package.json:5`); `src/index.js` has named exports only and no default export, so `import webpush from "web-push"` does not load in 4.x. @types/web-push 3.6.4 declares `supportedUrgency` (`index.d.ts:166`), which neither 3.6.7 nor 4.0.0 exports. 3 is the most-used major (`@codemod-models/web-push-3`); the crypto is the same in both.
- Verified against web-push 4.0.0 (`package.json`, `src/index.js`, `src/vapid-helper.js`, `src/encryption-helper.js`, `src/web-push-lib.js`, `src/web-push-constants.js`, `src/web-push-error.js`, `README.md`) and @types/web-push 3.6.4 (`index.d.ts`); see docs/security-models/verification/crypto-tier2.json.

It knows only `web-push`. Where a value comes from, and what runs before a call, is for a workflow to combine.

`tests/fixtures/app` checks that each API path is reached from code of the documented shape, through a namespace
import and aliased named imports. It does not check that the table is complete.
