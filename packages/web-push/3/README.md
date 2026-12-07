# @codemod-models/web-push-3

web-push: VAPID keys are ECDSA P-256 and the VAPID JWT ES256; payloads are encrypted with ephemeral ECDH P-256 and AES-128-GCM. The library fixes every algorithm.

`webPush().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `generateVAPIDKeys` (keygen, ECDSA P-256: `crypto.createECDH("prime256v1")`, `src/vapid-helper.js:40-66`), `setVapidDetails` (key-import of the VAPID key pair, `src/web-push-lib.js:53-68`), `getVapidHeaders` (jwt-sign, protocol VAPID, ES256: the header is `{ typ: "JWT", alg: "ES256" }`, `src/vapid-helper.js:215-230`), `encrypt` (encrypt, ECDH P-256 with an ephemeral `createECDH("prime256v1")` key, then http_ece AES-128-GCM, `src/encryption-helper.js:40-51`), `generateRequestDetails` and `sendNotification` (encrypt, ECDH P-256: they call `encrypt` for a payload, `src/web-push-lib.js:243-244`, and `getVapidHeaders` when VAPID details are set, `:278-286`).
- **One operation per API**: `generateRequestDetails` and `sendNotification` are recorded as the payload encryption (ECDH P-256); the ES256 VAPID signature they also make is in the note, and the key it uses is recorded where `setVapidDetails` or `generateVAPIDKeys` is called. Both are P-256.
- **Defaults**: `contentEncoding` is `aes128gcm` unless `options.contentEncoding` is `aesgcm` (`src/web-push-lib.js:111,171-175`); both use ECDH P-256 and AES-128-GCM. The VAPID JWT expires after 12 hours by default (`src/vapid-helper.js:14,209-213`). Neither changes an algorithm or a key size; there is no option for another curve or algorithm.
- **Out of scope**: `setGCMAPIKey` (a legacy GCM/FCM server key sent as `Authorization: key=...`, `src/web-push-lib.js:271,297`). **Inert**: `WebPushError`.
- 3.x is CommonJS (`src/index.js:11-21`, one `module.exports` object), so default, namespace and named imports all reach the same table. @types/web-push 3.6.4 declares `supportedUrgency` (`index.d.ts:166`), which 3.6.7 does not export.
- The most-used major (about 13.72M of 15.90M weekly downloads, against 2.18M for 4). Its crypto is the same as 4.0.0's (`@codemod-models/web-push-4`); 4 is ESM-only with named exports only.
- Verified against web-push 3.6.7 (`package.json`, `src/index.js`, `src/vapid-helper.js`, `src/encryption-helper.js`, `src/web-push-lib.js`, `src/web-push-constants.js`, `src/web-push-error.js`, `README.md`) and @types/web-push 3.6.4 (`index.d.ts`); see docs/security-models/verification/crypto-tier2.json.

It knows only `web-push`. Where a value comes from, and what runs before a call, is for a workflow to combine.

`tests/fixtures/app` checks that each API path is reached from code of the documented shape, through a default
import and aliased named imports. It does not check that the table is complete.
