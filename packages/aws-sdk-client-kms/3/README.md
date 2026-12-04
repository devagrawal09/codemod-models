# @codemod-models/aws-sdk-client-kms-3

The AWS KMS client: the commands that ask KMS to sign, verify, encrypt, agree a key, encapsulate or make a key, and the algorithm each names.

`awsSdkClientKms().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `SignCommand`, `VerifyCommand` (`SigningAlgorithm`), `EncryptCommand`, `DecryptCommand`, `ReEncryptCommand` (`EncryptionAlgorithm`), `CreateKeyCommand` (`KeySpec`, `CustomerMasterKeySpec`), `GenerateDataKeyPair(WithoutPlaintext)Command` (`KeyPairSpec`), `DeriveSharedSecretCommand` (`KeyAgreementAlgorithm`), `EncapsulateCommand`, `DecapsulateCommand` (`EncapsulationAlgorithm`), `GetParametersForImportCommand` (`WrappingAlgorithm`, `WrappingKeySpec`), and the same methods of the aggregated `KMS` client. The key is held by KMS, so a record is never confirmable from code, and an algorithm that is not a literal in reach is listed as a marker.
- Verified against @aws-sdk/client-kms 3.1185.0 (`dist-types/models/enums.d.ts`, `models_0.d.ts`, `KMS.d.ts`); see `docs/security-models/verification/crypto-kms.json`.

It knows only `@aws-sdk/client-kms`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 3.1185.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
