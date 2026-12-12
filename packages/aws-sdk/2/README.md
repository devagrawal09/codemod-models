# @codemod-models/aws-sdk-2

The AWS SDK for JavaScript v2: its KMS client's `sign`, `verify`, `encrypt`, `decrypt`, `createKey`, `deriveSharedSecret` and relatives, and the algorithm each names. This section covers the KMS security API; see below for S3 and DynamoDB inventory.

`awsSdk().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `KMS().sign`, `verify` (`SigningAlgorithm`), `encrypt`, `decrypt`, `reEncrypt` (`EncryptionAlgorithm`), `createKey`, `generateDataKeyPair`, `generateDataKeyPairWithoutPlaintext` (the key spec), `deriveSharedSecret` (`KeyAgreementAlgorithm`), `getParametersForImport` (`WrappingAlgorithm`). The same methods are listed for `aws-sdk/clients/kms`, whose module is the `KMS` class.
- Only the KMS client is listed by the security API. v2 has no `encapsulate`/`decapsulate` and its enums lack the Ed25519, ML-DSA and ML-KEM specs that v3 has.
- Verified against aws-sdk 2.1693.0 (`clients/kms.d.ts`); see `docs/security-models/verification/crypto-kms.json`.

It knows only `aws-sdk`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 2.1693.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

## Inventory API

Read-only source model for AWS SDK for JavaScript 2.x. Understands namespace/named SDK imports, core CommonJS forms, service subpaths, constructor calls, generic service operations, direct requests, inline callbacks, relative ESM imports, `.promise()`, request `.eachPage()`/`.eachItem()`, `waitFor()`, and recognized global config/credential helpers.

### Source inspection and edit helpers

- `inspect(root, options?) → Facts`: collect v2 locations and concepts.
- `publicFacts(facts)`: plain, allow-listed fact data suitable for logging.
- `readSafePromiseGroup(root, supported) → MigrationFacts | null`: identify a transactionally safe group of directly bound clients and one-argument request-plus-promise calls. The consumer supplies the supported-service/operation policy.
- `editMethod(call, method)`: return a node-bound `Edit` to replace the operation token. Does not commit.
- `named(node)`, `stringValue(node)`: small public AST helpers. `Service`, `Source`, `Client`, `ClientCall`, `MigrationFacts`: types for scoped import groups, bound constructions and indivisible requests.

### Fact contract

- `Location`: relative file, UTF-8 start/end, 1-based start line/column. `Located`: location plus live JSSG node; nodes are context-bound and must not be serialized or reused in another file.
- `ClientFact`: construction, optional local binding, service, static config key names and credential presence. `OperationFact`: method/command and call form, receiver, construction location when resolved, and `ResourceFact` array. `ResourceFact`: bucket/table, static value or `null`, source location.
- `ConfigFact`: explicit global config/credential helper use and known setting keys. `Facts`: clients, operations, configuration and an import indicator. `ReadOptions`: optional `semanticLanguage` enables an unambiguous project semantic lookup for imported client declarations.
- Import and credential-provider attribution is deliberately bounded. Configuration and credential values are not included in `publicFacts`; live AST nodes designate locations and still expose source if explicitly dereferenced, so consumers should use the allow-listed serializer for logs.

The [inventory example](examples/inventory) is read-only. Client construction, operations and config facts are syntax observations, not proof of which account, endpoint, region, table or bucket is used in production. Computed, aliased-through-factory, dynamically exported or ambiguous clients are not inferred. `aws-sdk` or modular imports are not evaluated. JS, TS and TSX are available through the native workflow; the fact fixtures exercise JavaScript and cross-file imports.

## Checks

From this package, run `npm test` and `npm run typecheck`. The fixtures compare source bytes and structured findings.
