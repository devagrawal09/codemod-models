# @codemod-models/crypto-inventory-1

Concept model: a public-key crypto inventory for post-quantum audits. It holds standards (JWA, Web Crypto, curve and key
type names, the verdicts, the output formats) and generic logic, and names no library: each call is classified from
the facts it is given. The JS/TS scan also inventories asymmetric JWK object literals without needing a library
call or an import; it reports public algorithm metadata, never the key bytes.

```ts
const facts = securityFacts();
const ctx = facts.context(libraries, "typescript");
const scan = await cryptoInventory().scan(root, ctx);                       // JS/TS: uses, headers, lookalikes, markers, notInApiTable
const reexports = cryptoInventory().rustReexports(root, path, crates);       // Rust: pub use barrels of modeled crates
const rust = await cryptoInventory().scanRust(root, crates, reexports, versions); // Rust: uses, imports, headers; versions from Cargo.lock pick the crate fact
const output = cryptoInventory().assemble(parts);                            // the pqc-audit/2 output, with coverage.models
const { findings, ledger, cbom, report } = cryptoInventory().finalize(output, { review });
```

| Verdict | Meaning |
| --- | --- |
| `confirmable` | code fixes family, algorithm and key size; becomes `confirmed` only with a review overlay entry |
| `needs_validation` | the algorithm or size is not in code (config, key material, library default, a parameter) |

A `{ absent, default }` rule applies only when none of those arguments is passed, and the finding's evidence says `library default`. An explicit option, even one whose value is not a literal, wins over a `fixed` rule. A rule whose arguments are not the algorithm arguments fills a missing size or curve once the family matches (`createKey("RSA")` with no size is 2048); it does not choose the family. An allow-list item may be a string, a number (`-7`) or an enum member (`COSEALG.ES256`).
| `rejected` | the name resolves to repository code, not a crypto library |
| `out_of_scope` | hash, MAC, symmetric or random API |

The formats are ports of the PQC prototype's `finalize.mjs`: upstream-schema findings and coverage ledger
(Factory-AI/migrate-post-quantum @ 6f636d23, MIT) and a CycloneDX 1.6 CBOM (a port of upstream `export-cbom.cjs`, with a
deterministic serial number). The pinned upstream validators check them in this package's and `pqc-audit`'s tests.

### Rust receiver facts

Use crate-relative paths in `RustCrate.returns` and `RustCrate.fields` to describe the type of a call
result and its fields. For example, a modeled `Client::start` may return `{ type: "StartResult", fallible: true }`,
with `fields: { StartResult: { state: "Client" } }`. This lets the scan resolve `Client::start(..)?.state`
as a `Client` without assuming anything about an unrelated `.state` field. A return or field fact proves
the receiver type, not an operation or an algorithm. Keep those facts on the exact method, such as `Client().verify`.

In a workspace, the scan can apply the same exact facts to a crate's own API. It starts from a Rust
symbol or call-graph declaration and checks the owning Cargo library and module chain before using
the model. Aliases and re-exports do not become new model paths. Unresolved symbols, unrelated
packages, bin/test targets, and remapped source files without a proven library path are not matched by
their names.
