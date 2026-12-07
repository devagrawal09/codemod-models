# @codemod-models/node-rsa-1

node-rsa 1: every key is RSA (2048 bits when generated without a size); encrypt defaults to RSA-OAEP, sign to RSASSA-PKCS1-v1_5 with SHA-256.

`nodeRsa().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: the class, which is the module (`new NodeRSA({ b })` generates a key, `b` is its size; `new NodeRSA(keyData, format, options)` imports one; it also works without `new`); on an instance, `generateKeyPair(bits, exp)`, `importKey`, `exportKey`, `encrypt` / `decrypt`, `encryptPrivate` / `decryptPublic`, `sign` / `verify` and `setOptions`. Every one is RSA; the methods take the key size from the call that made the instance.
- **Defaults**: `generateKeyPair()` and `new NodeRSA({})` make a 2048-bit key with exponent 65537 (`src/NodeRSA.js:72-76,156-158`). Encryption is RSA-OAEP with SHA-1 (`src/NodeRSA.js:30,60-64`, `src/schemes/oaep.js:25`). Signing is RSASSA-PKCS1-v1_5 with SHA-256 (`src/NodeRSA.js:31,55-59`).
- **Not cryptography**: `isPrivate`, `isPublic`, `isEmpty`, `getKeySize`, `getMaxMessageSize`.
- **Limits**: the constructor is listed as key generation, since `b` is the only algorithm parameter it takes; when it imports a key the size is in the key data, so the record is not confirmable. The padding scheme set by `encryptionScheme` / `signingScheme` options is not read: the family (RSA) and size are.
- Verified against node-rsa 1.1.1 (`src/NodeRSA.js`, `src/schemes/oaep.js`, README.md) and @types/node-rsa 1.1.4; see `docs/security-models/verification/crypto-tier2.json`.

It knows only `node-rsa`. Where a value comes from, and what runs before a call, is for a workflow to combine.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
