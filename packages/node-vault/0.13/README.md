# @codemod-models/node-vault-0.13

HashiCorp Vault client: it stores and reads secrets, and its transit calls ask Vault to make keys and encrypt or decrypt with a key Vault holds.

`nodeVault().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `transitCreateKey` (keygen; the Vault key type is passed in the request body and is not resolved by this model), `encryptData`, `decryptData`, `rewrapData` (the key Vault holds decides; transit keys are often AES). Each is a key-management marker, never a confirmable record.
- **Switches**: `rpDefaults.strictSSL: false`, `requestOptions.strictSSL: false` and `requestOptions.agentOptions.rejectUnauthorized: false` turn off TLS verification of the Vault endpoint.
- Its secret reads belong to the secrets concept (see the roadmap).
- Verified against node-vault 0.13.0 (`index.d.ts`, `src/commands.js`, `src/index.js`); the `rpDefaults.strictSSL` switch was added in `docs/security-models/verification/majors-crypto-auth.json`; see `docs/security-models/verification/crypto-kms.json`.

It knows only `node-vault`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 0.13.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
