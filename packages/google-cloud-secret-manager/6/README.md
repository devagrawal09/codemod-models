# @codemod-models/google-cloud-secret-manager-6

Google Cloud Secret Manager client 6: it stores and reads secrets. It has no public-key operation of its own.

`googleCloudSecretManager().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- It has no public-key operation of its own, and the model says so (`none`). Its secret reads belong to the secrets concept (see the roadmap).
- Same facts as the 8 model: 6.3.0 has the same `build/src/index.d.ts` and the same `SecretManagerServiceClient` methods.
- Verified against @google-cloud/secret-manager 6.3.0 (`build/src/index.d.ts`, `build/src/v1/secret_manager_service_client.d.ts`). The most-used major (docs/security-models/data/most-used-majors.json); the record is `docs/security-models/verification/majors-crypto-auth.json`; see `docs/security-models/verification/crypto-kms.json`.

It knows only `@google-cloud/secret-manager`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 6.3.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
