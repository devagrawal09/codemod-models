# @codemod-models/aws-sdk-2

The AWS SDK for JavaScript v2: its KMS client's `sign`, `verify`, `encrypt`, `decrypt` and `createKey`, and the algorithm each names. Nothing else of the SDK is modeled.

`awsSdk().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `KMS().sign`, `verify` (`SigningAlgorithm`), `encrypt`, `decrypt`, `reEncrypt` (`EncryptionAlgorithm`), `createKey`, `generateDataKeyPair` (the key spec).
- Only the KMS client is modeled; other services of the SDK are not listed.

It knows only `aws-sdk`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 2.1693.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
