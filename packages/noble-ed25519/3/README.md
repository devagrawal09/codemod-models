# @codemod-models/noble-ed25519-3

@noble/ed25519 3: every signing, verifying and key call is Ed25519, in a sync and an async form.

`nobleEd25519().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations** (all fixed to Ed25519, 256-bit): `sign`, `signAsync` (sign); `verify`, `verifyAsync` (verify); `keygen`, `keygenAsync`, `utils.randomSecretKey` (keygen); `getPublicKey`, `getPublicKeyAsync`, `utils.getExtendedPublicKey`, `utils.getExtendedPublicKeyAsync` (key-export); `Point.fromBytes`, `Point.fromHex` (point decoding, `other`).
- **Out of scope**: `hash`, `hashes.sha512`, `hashes.sha512Async` (SHA-512), `etc.randomBytes`. **Inert**: `etc.bytesToHex`, `etc.hexToBytes`, `etc.concatBytes`, `etc.mod`, `etc.invert`.
- **Defaults**: `verify`/`verifyAsync` use ZIP-215 rules unless `{ zip215: false }` is passed (`index.js:651-655`, `index.d.ts:193-200`); `keygen(seed?)`/`keygenAsync(seed?)` draw a random 32-byte seed when none is given (`index.js:796-841`, `index.d.ts:297-331`). Neither changes the algorithm or key size. The sync forms throw unless `hashes.sha512` is set (`index.d.ts:131-134,171-176`).
- **Sync and async across majors**: in 3.x and 2.x `sign`/`verify`/`getPublicKey` are synchronous and `signAsync`/`verifyAsync`/`getPublicKeyAsync` are the async forms (3.2.0 `index.d.ts:128-253`; 2.3.0 `index.d.ts:102-122`). In 1.x `sign`/`verify`/`getPublicKey` are async, the sync forms are `sync.sign`/`sync.verify`/`sync.getPublicKey`, and 1.x also has X25519 (`getSharedSecret`, `curve25519`) (1.7.5 `lib/index.d.ts:111-140`). 3 is both the latest and the most-used major (about 3.10M of 4.53M weekly downloads), so 1.x and 2.x have no package: on code that declares them, `sign`/`verify`/`getPublicKey` still read as Ed25519, and the 1.x-only paths (`sync.*`, `getSharedSecret`, `curve25519.*`, `utils.randomPrivateKey`) show as calls not in the API table.
- Not in the table: `Point` arithmetic (`multiply`, `add`, ...), `Point.BASE`/`Point.ZERO`, and `Point.CURVE()`.
- Verified against @noble/ed25519 3.2.0 (`index.d.ts`, `index.js`, `README.md`); the 1.x and 2.x differences against 1.7.5 (`lib/index.d.ts`) and 2.3.0 (`index.d.ts`); see docs/security-models/verification/crypto-tier2.json.

It knows only `@noble/ed25519`. Where a value comes from, and what runs before a call, is for a workflow to combine.

`tests/fixtures/app` checks that each API path is reached from code of the documented shape, through a namespace
import and aliased named imports. It does not check that the table is complete.
