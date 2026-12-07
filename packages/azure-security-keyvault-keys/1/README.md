# @codemod-models/azure-security-keyvault-keys-1

Azure Key Vault Keys for Rust: key creation, public-key retrieval, signing, and RSA encryption.

```ts
import { azureSecurityKeyvaultKeys } from "@codemod-models/azure-security-keyvault-keys-1";
const crates = azureSecurityKeyvaultKeys().security();
```

Verified against `azure_security_keyvault_keys` [1.0.1](https://static.crates.io/crates/azure_security_keyvault_keys/azure_security_keyvault_keys-1.0.1.crate): `src/clients.rs` and `src/generated/{clients/key_client.rs,models/{models,enums}.rs}`. `create_key` takes `kty` with optional RSA `key_size` or EC `curve`. `sign`, `verify`, `encrypt`, `decrypt`, `wrap_key` and `unwrap_key` take a request `algorithm`. AES, octet keys and HMAC are outside a public-key audit. `get_key` can return public material for asymmetric keys, but can also return metadata for symmetric keys, so it does not establish an algorithm. The pinned SDK does not advertise ML-DSA/ML-KEM enums.
