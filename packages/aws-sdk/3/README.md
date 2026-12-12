# @codemod-models/aws-sdk-3

Read-only source model for AWS SDK for JavaScript 3.x. Understands modular package imports including supported CJS and namespace forms, base and DocumentClient construction, local and resolved cross-file clients, `send(new Command(...))`, aggregated calls, paginators, waiters and recognizable credential providers/options.

### Public API

- `inspect(root, options?) → Facts`: collect v3 locations and concepts.
- `publicFacts(facts)`: plain, allow-listed fact data suitable for logging.
- `lookupCommand(service, operation) → TargetSymbol | null`, `clientSymbols(service) → TargetSymbol[]`: supported modular imports for S3 and DynamoDB document usage.
- `editClient(node, service, names, config)`, `editSend(node, receiver, command, argumentsText)`, `editImports(node, entries, commonJs)`, `editConfigKey(node,name)`: build node-bound edits, never apply or write them.
- `renderClientConfig(original, configNode?, pathStyleKey?)`: format recognized config as source text for insertion, without writing. `TargetSymbol` is module/name; `ImportBinding` adds a local alias.

### Fact contract

- `Location`: relative file, UTF-8 start/end, 1-based start line/column. `Located`: location plus live JSSG node; nodes are context-bound and must not be serialized or reused in another file.
- `ClientFact`: construction, optional local binding, service, static config key names and credential presence. `OperationFact`: method/command and call form, receiver, construction location when resolved, and `ResourceFact` array. `ResourceFact`: bucket/table, static value or `null`, source location.
- `ConfigFact`: explicit global config/credential helper use and known setting keys. `Facts`: clients, operations, configuration and an import indicator. `ReadOptions`: optional `semanticLanguage` enables an unambiguous project semantic lookup for imported client declarations.
- Import and credential-provider attribution is deliberately bounded. Configuration and credential values are not included in `publicFacts`; live AST nodes designate locations and still expose source if explicitly dereferenced, so consumers should use the allow-listed serializer for logs.

The [inventory example](examples/inventory) is read-only. Client construction, operations and config facts are syntax observations, not proof of which account, endpoint, region, table or bucket is used in production. Computed, aliased-through-factory, dynamically exported or ambiguous clients are not inferred. `aws-sdk` or modular imports are not evaluated. JS, TS and TSX are available through the native workflow; the fact fixtures exercise JavaScript and cross-file imports.

## Checks

From this package, run `npm test` and `npm run typecheck`. The fixtures compare source bytes and structured findings.
