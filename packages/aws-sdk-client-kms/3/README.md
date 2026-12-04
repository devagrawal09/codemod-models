# @codemod-models/aws-sdk-client-kms-3

The AWS KMS client: the commands that ask KMS to sign, verify, encrypt or make a key, and the algorithm each names.

`awsSdkClientKms().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `SignCommand`, `VerifyCommand` (`SigningAlgorithm`), `EncryptCommand`, `DecryptCommand`, `ReEncryptCommand` (`EncryptionAlgorithm`), `CreateKeyCommand` and `GenerateDataKeyPairCommand` (the key spec), `GetPublicKeyCommand`. The key is held by KMS, so a record is never confirmable from code, and an algorithm that is not a literal in reach is listed as a marker.

It knows only `@aws-sdk/client-kms`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 3.1184.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
