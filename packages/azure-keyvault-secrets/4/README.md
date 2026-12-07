# @codemod-models/azure-keyvault-secrets-4

Azure Key Vault secrets client: it stores and reads secrets. It has no public-key operation of its own.

`azureKeyvaultSecrets().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- It has no public-key operation of its own, and the model says so (`none`). Its secret reads belong to the secrets concept (see the roadmap).
- Verified against @azure/keyvault-secrets 4.12.0 (`dist/esm/index.d.ts`); see `docs/security-models/verification/crypto-kms.json`.

It knows only `@azure/keyvault-secrets`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 4.12.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
