# @codemod-models/google-cloud-kms-5

Google Cloud KMS 5: the calls that make a key version or ask KMS to sign, decrypt or decapsulate with one, and the algorithm the code names.

`googleCloudKms().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `createCryptoKey` (`cryptoKey.versionTemplate.algorithm`), `importCryptoKeyVersion` and `importTrustedKeyWrappedCryptoKeyVersion` (`algorithm`), `createImportJob` (`importJob.importMethod`), `createCryptoKeyVersion`, `asymmetricSign`, `asymmetricDecrypt`, `decapsulate` (the key version decides). `encrypt`, `decrypt`, `rawEncrypt`, `rawDecrypt`, `macSign`, `macVerify`, `generateRandomBytes` and `exportTrustedKeyWrappedCryptoKeyVersion` are symmetric. The key is held by KMS, so a record is never confirmable from code, and an algorithm that is not a literal in reach is listed as a marker.
- Same facts as the 6 model: 5.7.0 has the same `KeyManagementServiceClient` methods and the same `CryptoKeyVersionAlgorithm` and `ImportJob.ImportMethod` values (ML-KEM, X-Wing, ML-DSA and SLH-DSA included). Earlier 5.x releases have fewer algorithm values; a value they lack cannot appear in code written for them.
- Verified against @google-cloud/kms 5.7.0 (`build/protos/protos.json` `CryptoKeyVersionAlgorithm`, `ImportJob.ImportMethod`; `build/src/v1/key_management_service_client.d.ts`; `build/src/index.d.ts`). The most-used major (docs/security-models/data/most-used-majors.json); the record is `docs/security-models/verification/majors-crypto-auth.json`; see `docs/security-models/verification/crypto-kms.json`.

It knows only `@google-cloud/kms`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 5.7.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
