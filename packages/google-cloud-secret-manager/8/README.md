# @codemod-models/google-cloud-secret-manager-8

Google Cloud Secret Manager client: it stores and reads secrets. It has no public-key operation of its own.

`googleCloudSecretManager().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- It has no public-key operation of its own, and the model says so (`none`). Its secret reads belong to the secrets concept (see the roadmap).
- Verified against @google-cloud/secret-manager 8.0.0 (`build/src/v1/secret_manager_service_client.d.ts`); see `docs/security-models/verification/crypto-kms.json`.

It knows only `@google-cloud/secret-manager`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 8.0.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
