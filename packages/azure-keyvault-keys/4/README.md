# @codemod-models/azure-keyvault-keys-4

Azure Key Vault keys: the `CryptographyClient` calls that ask Key Vault to sign, verify, wrap or encrypt, and the algorithm each names.

`azureKeyvaultKeys().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `encrypt`, `decrypt`, `wrapKey`, `unwrapKey`, `sign`, `verify`, `signData`, `verifyData` on a `CryptographyClient` (the algorithm argument, `KnownEncryptionAlgorithms` / `KnownSignatureAlgorithms` / `KeyWrapAlgorithm`); `createKey` (the key type), `createRsaKey` (`keySize`), `createEcKey` (`curve`), `importKey` (the JWK's `kty`) and `releaseKey` (the export wrapping `algorithm`) on a `KeyClient`. The key is held by Key Vault, so a record is never confirmable from code, and an algorithm that is not a literal in reach is listed as a marker.
- Key Vault names secp256k1 `P-256K`; the shared curve vocabulary does not know that name, so such a key is listed with its curve unresolved.
- A `CryptographyClient` built from a local `JsonWebKey` runs some operations locally; the model treats every client as service-held.
- Verified against @azure/keyvault-keys 4.11.0 (`dist/esm/cryptographyClient.d.ts`, `index.d.ts`, `models/models.d.ts`); see `docs/security-models/verification/crypto-kms.json`.

It knows only `@azure/keyvault-keys`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 4.11.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
