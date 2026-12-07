# @codemod-models/node-rsa-2

node-rsa 2: every key is RSA (2048 bits when generated without a size); encrypt defaults to RSA-OAEP, sign to RSASSA-PSS with SHA-256.

`nodeRsa().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: the class, as the default export or the named `NodeRSA` (`new NodeRSA({ b })` generates a key, `b` is its size; `new NodeRSA(keyData, format, options)` imports one); on an instance, `generateKeyPair(bits, exp)`, `importKey`, `exportKey`, `encrypt` / `decrypt`, `encryptPrivate` / `decryptPublic`, `sign` / `verify` and `setOptions`. Every one is RSA; the methods take the key size from the call that made the instance.
- **Defaults**: `generateKeyPair()` and `new NodeRSA({})` make a 2048-bit key with exponent 65537 (`dist/index.node.js:3761-3766,3779`). Encryption is RSA-OAEP with SHA-1 (`dist/index.node.js:3267,3279-3280`). Signing is RSASSA-PSS with SHA-256 and a 20-byte salt (`dist/index.node.js:3268,3277-3278,4089`): 1.x signed with PKCS#1 v1.5 by default (`MIGRATION.md`, Step 7).
- **Not cryptography**: `isPrivate`, `isPublic`, `isEmpty`, `getKeySize`, `getMaxMessageSize`.
- **Limits**: the constructor is listed as key generation, since `b` is the only algorithm parameter it takes; when it imports a key the size is in the key data, so the record is not confirmable. The padding scheme set by `encryptionScheme` / `signingScheme` options is not read: the family (RSA) and size are.
- Verified against node-rsa 2.1.0 (`dist/index.node.d.ts`, `dist/index.node.js`, `dist/index.node.cjs`, `MIGRATION.md`, README.md); see `docs/security-models/verification/crypto-tier2.json`.

It knows only `node-rsa`. Where a value comes from, and what runs before a call, is for a workflow to combine.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
