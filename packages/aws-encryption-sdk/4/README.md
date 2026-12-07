# @codemod-models/aws-encryption-sdk-4

AWS Encryption SDK Python 4.0: RSA wrapping keys and MPL RSA keyrings.

```ts
import { awsEncryptionSdk } from "@codemod-models/aws-encryption-sdk-4";
const libraries = awsEncryptionSdk().security();
```

Verified against PyPI `aws-encryption-sdk` 4.0.7 wheel (`key_providers/raw.py`, `internal/crypto/wrapping_keys.py`, `identifiers.py`) and optional `aws-cryptographic-material-providers` 1.11.3 wheel (`mpl/`, `smithygenerated/aws_cryptography_materialproviders/{client,models}.py`). The legacy raw master-key provider obtains its wrapping algorithm through `WrappingKey`: only its RSA variants are public-key use. RSA keyring factories in the separately imported MPL are explicit RSA; no padding/key size is inferred from an opaque input. Generic AES keyrings and KMS master-key providers are not RSA evidence.
