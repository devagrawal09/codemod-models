# @codemod-models/azure-keyvault-keys-4

Azure Key Vault keys: the `CryptographyClient` calls that ask Key Vault to sign, verify, wrap or encrypt, and the algorithm each names.

`azureKeyvaultKeys().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `encrypt`, `decrypt`, `wrapKey`, `unwrapKey`, `sign`, `verify`, `signData`, `verifyData` on a `CryptographyClient` (the algorithm argument); `createKey`, `createRsaKey`, `createEcKey`, `importKey` on a `KeyClient`. The key is held by Key Vault, so a record is never confirmable from code, and an algorithm that is not a literal in reach is listed as a marker.

It knows only `@azure/keyvault-keys`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 4.11.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
