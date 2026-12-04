# @codemod-models/node-vault-0.10

HashiCorp Vault client 0.10: it stores and reads secrets, and its transit calls ask Vault to encrypt or decrypt with a key Vault holds.

`nodeVault().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `encryptData`, `decryptData` (the key Vault holds decides; transit keys are often AES). Each is a key-management marker, never a confirmable record.
- **Switches**: `rpDefaults.strictSSL: false` turns off TLS verification of the Vault endpoint.
- Differences from the 0.13 model: 0.10 has no `transitCreateKey` or `rewrapData` command (other transit calls go through `write`). Its axios wrapper passes only the method, URI, headers and JSON body of a request, so `requestOptions.strictSSL` and `requestOptions.agentOptions` have no effect at 0.10.10 (they did in the 0.10 releases built on `request`, which this model does not cover); only `rpDefaults.strictSSL` reaches the https agent.
- Its secret reads belong to the secrets concept (see the roadmap).
- Verified against node-vault 0.10.10 (`index.d.ts`, `src/commands.js`, `src/index.js`). The most-used major (docs/security-models/data/most-used-majors.json); the record is `docs/security-models/verification/majors-crypto-auth.json`; see `docs/security-models/verification/crypto-kms.json`.

It knows only `node-vault`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 0.10.10; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
