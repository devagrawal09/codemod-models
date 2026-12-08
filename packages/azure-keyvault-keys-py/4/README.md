# @codemod-models/azure-keyvault-keys-py-4

Azure Key Vault Keys Python 4.12: key creation and cryptography operations.

```ts
import { azureKeyvaultKeysPy } from "@codemod-models/azure-keyvault-keys-py-4";
const libraries = azureKeyvaultKeysPy().security();
```

Verified against PyPI `azure-keyvault-keys` 4.12.0 wheel (`azure/keyvault/keys/{_client,_enums}.py`, `crypto/{_client,_enums}.py`, and the `aio` counterparts). Models RSA/EC key creation, sign/verify, and RSA encryption/decryption and wrapping on SDK receivers. `get_key` is not intrinsically public-key retrieval since it also gets symmetric keys.
