# pqc-audit

An audit-only public-key inventory of one repository, for a post-quantum migration: where the code uses RSA, ECDSA,
EdDSA, ECDH, DH or DSA, how much of each use the code itself decides, and whether an entry point reaches it. No
network, no AI, and no key or secret files opened. It never changes your existing files; it adds its report under `pqc-report/`.

```sh
cd your-repo
npx codemod@next @codemod/pqc-audit      # then open pqc-report/report.html
```

No parameter is needed. From a checkout of this package: `codemod workflow run -w workflow.ts --target <repo>`.

The terminal shows a short summary; the first line is the one-line answer:

```
PQC audit of my-app: 6 public-key uses found in code, 1 reachable from an entry point
  Verdicts:   0 confirmed, 6 need validation, 0 rejected (named like crypto, not crypto)
  Severity:   none rated yet (severity comes from .pqc-review.json, see the README)
  Reach:      1 from an entry point, 1 called internally only, 1 no callers found, 1 at module load, 2 not computed
  ...
  Next:
    1. Open pqc-report/report.html: click a finding for how it is reached, how it was resolved and what blocks a confirmed verdict.
    2. Start with the 1 finding an entry point reaches (filter Reach: entry point).
    ...
```

## Outputs

All in `pqc-report/`. Two runs on the same commit write the same bytes; a later run replaces the files whose content
changed and never scans `pqc-report/`. If `pqc-report/` is in `.gitignore` and a report file already exists with
different content, the run stops: a workflow cannot rewrite files `.gitignore` hides. Take it out of `.gitignore`,
or delete `pqc-report/`, and run again.

| File | What |
| --- | --- |
| `report.html` | one self-contained page (works offline): counts, and the findings in a table you can filter by text, verdict and reach; click a row for its reach chain, how the call was resolved, the wrapper chain when the call goes through a function of this repository, what blocks a confirmed verdict and what to check next |
| `REPORT.md` | the same as Markdown, plus candidate lines, lookalikes, markers, libraries no model covers, post-quantum identifiers, crypto libraries in dependency manifests, key and secret files (names only), private key blocks inside other files (location only) and coverage |
| `findings.json` | `pqc-audit-report/2`: `summary`, `findings` (one record per finding, with `reach`, `evidence_level` and the confirming `review` entry), `dependencies`, `privateKeyBlocks`, `postQuantum` and `audit` (the whole `pqc-audit/2` output) |
| `cbom.json` | a CycloneDX 1.6 CBOM of counted, non-rejected findings, grouped by algorithm, key size and primitive (verdict and reach as properties; each counted site becomes an occurrence) |
| `factory/findings.json`, `factory/coverage-ledger.json`, `factory/cbom.json` | the findings, coverage ledger and confirmed-only CBOM in the schema of Factory-AI/migrate-post-quantum; they pass its pinned validators (`tests/upstream-6f636d23/`) |

The run's output (`run_finished.output` with `--format jsonl`) is the counts: `confirmed`, `needsValidation`,
`rejected`, `reachableFromEntryPoint`, `testOnly`, `byFamily`, `candidateLines` (also as `textMatches`, its 1.0.x name), `report`. `--param output=full` returns the
`pqc-audit/2` output with `report` (summary, findings with reach, files written) and `formats` (the Factory forms).

Parameters, all optional (`--param key=value`):

| Param | What |
| --- | --- |
| `name` | repository name in the report (default: the target directory's name) |
| `unit` | coverage unit id (default `repo/<name>`) |
| `review` | path, inside the target, of a review file (default `.pqc-review.json` when present) |
| `reviewJson` | the review entries inline, as JSON |
| `asOf` | a date (`YYYY-MM-DD`) for the CBOM timestamps (left out by default so two runs are byte-identical) |
| `output=full` | make the run's output the whole result instead of the counts (`formats=true` is an alias) |
| `include`, `ts`, `tsx`, `js`, `rust`, `py`, `walk` | narrow the scan (globs; JSON arrays as text); `rust='[]'` or `py='[]'` turns that pass off |
| `includeJsTests=true` | run full semantic analysis on JavaScript and TypeScript test files |

By default, JS/TS files named `*.test.*` or `*.spec.*`, or under test and spec directories, get text scanning and a
syntax-only pass for direct modeled crypto calls. This also applies to type-check test conventions (`test-d/`,
`type-tests/`, `*.test-d.*`, and `*-tests.*`). It keeps direct findings, but does not follow cross-file
values or discover wrappers starting in tests, and labels the syntax-only matches `test-only` without a call-graph walk.
The coverage section records that limit. The 2.1 engine's shared workspace index can still include tests
when resolving production code. A test can therefore appear as a caller of a production wrapper.
Calls proven to use only symmetric crypto are omitted; unknown and mixed calls remain.

In the full JS/TS pass, embedded asymmetric JWK objects (RSA, EC, OKP) are findings at the literal,
even if they sit in an array or exported config. They use the `key-import` category for key material,
not as evidence of an executed import. The audit reports the algorithm and size it can read from
the literal's public fields, never the key bytes. It does not follow config references or read JSON
fixtures as key material. Standalone JWK literals in JS/TS test files require `includeJsTests=true`.

## Reach

JavaScript, TypeScript, Python and Rust findings can have `reach`: the callers of the function around the use, walked with
`callGraph(...).callers` up to 6 calls, looking for what calls in from outside the code:

- package exports (`entryPoints(lang)`),
- the route handlers and server actions of the Express 4/5, Hono 4 and Next.js 16 models (`security().entryPoints`),
- Rust binary `main`, public library API, and other roots recognized by `entryPoints("rust")`, plus modeled Axum routes and explicitly qualified Actix Web and Poem handler attributes. Test roots are kept separate from production roots. Registration or a known entry point is not proof that the application takes the path at runtime.

| `reach.status` | Meaning |
| --- | --- |
| `entry-point` | an entry point calls down to this use; `entries[]` holds each one (nearest first, up to 5) with its `chain`: entry point first, the function around the use last, each link with the `callSite` where it calls the next |
| `test-only` | the use is in test code, or all known caller roots are in tests and no non-test entry point was found. Test path conventions include the JS/TS patterns above and `test_*.py` / `*_test.py`; Rust also recognizes `#[test]` and `#[cfg(test)]` on the enclosing code. This count (`testOnly`) is separate from `reachableFromEntryPoint`. |
| `called` | the function has callers, but none within 6 calls is a known entry point |
| `no-callers` | no caller found: dead code, or a call the analysis cannot see (dynamic dispatch, a convention-based framework) |
| `top-level` | outside a function (for example, at module load or in a Rust initializer) |
| `not-computed` | a command-line finding, a use the analysis could not locate in a call graph, or the lookup failed (`error`) |

Reach never changes a verdict: it orders the work.

JavaScript wrapper call sites get their own reach, starting at the function containing each
invocation. The shared implementation remains in `findings.json` for reference but is not
counted again.

Rust method findings point to the method in the chain. When the call graph uniquely resolves a
call to a local helper with a classified crypto operation, the report also lists the call with
links to the original operation and any intervening call sites. This follows up to four exact
local hops; after the first, dataflow must link each intermediate call's result to its helper's
return. This evidence does not show which branch runs or which algorithm is used at the call site.
Async helper calls must be awaited at the site. A literal callback counts only when its exact
parameter is invoked by the helper; storing or returning a callback is not execution. In tests,
a simple `assert!(helper(...).is_ok())` or `.is_err()` can link to a helper when the operand
resolves to that exact function. Reach is computed separately from the function containing each site.

Receiver methods use the declared type or a resolved constructor or return type, including local
type aliases and common Rust `Result`/`Option` unwrapping. The audit can also follow modeled factory
fields and direct `Ok(...)` bindings to an exact method fact, even if dependency source is absent.
A matching method or short type name alone is not evidence. For Rust trait dispatch, a finding can
link to compatible classified operations in possible workspace implementations across files. A
candidate with no classified operation doesn't rule out an operation in another candidate. These
findings need validation: the call graph doesn't prove which implementation, branch, curve, or key
size is used at runtime.

For a resolved Rust function path, an exact model fact supplies the operation before name-based
rules. Algorithm evidence is separate: identifying a JWT verification call does not tell the
audit which algorithm its validation settings allow.

## Review file

`.pqc-review.json` in the target (or `--param review=...`) rates findings the code fully fixes; a scan does not
judge severity, exposure or blast radius. An entry for a `confirmable` place turns `needs_validation` into `confirmed`:

```json
{ "reviewer": "name", "entries": [ { "file": "src/a.ts", "line": 8,
  "severity": { "level": "high", "rationale": "..." }, "exposure": { ... }, "blast_radius": { ... },
  "control": "first_party", "migration": { ... } } ] }
```

Fields follow upstream's `findings-schema.json`; `unit` is optional (default: this repository's unit). As in 1.0.x,
only an entry with a `severity` confirms a finding: entries without one are ignored, and the summary and `REPORT.md`
say how many. The workflow only reads the review file (it never writes it), so the same entries apply on every run
for as long as the file and line still match. To rate a wrapper call, use the call site's file and line,
not the shared implementation's. If the call site doesn't establish the algorithm or key size,
trace that site's inputs first; a review entry cannot supply missing evidence. The confirming entry
is copied onto the finding in `findings.json` (`review`). The Factory exports describe the underlying
inventory, not the separate wrapper call-site rows.

## Changes from 0.1 (2.0-era invocation)

- Runs with no parameters: `name` defaults to the target directory's name, `unit` to `repo/<name>`.
- Writes `pqc-report/` (no longer read-only toward the target; nothing outside `pqc-report/` changes).
- The run's output is the counts by default, not the `pqc-audit/2` object: pass `--param output=full` for it.
- `formats` in the full output no longer has `report` (the Markdown): it is `pqc-report/REPORT.md` now.
- `pqc-report/**` and the review file are left out of the scan and of `coverage.files`.
- `crypto-inventory-1`: `Reach` has `entries` (entry points with call chains); `scan()` takes `entries` (framework
  entry points by place). Verdicts and blockers are unchanged.

## How it is built

| Piece | What it does here |
| --- | --- |
| `scan-crypto-1` (tool) | Upstream candidate scanner: places to read, file and line only. Secret and key files are excluded by glob and never opened. |
| `crypto-cli-1` (tool) | Command lines of crypto tools in build scripts and CI (text match on one line, labeled). |
| library models (`node-24`, `web-platform-1`, `jose-6`, `jsonwebtoken-9`, `node-forge-1`, KMS SDKs, ...) | Each library's `crypto` facts: how each API fixes its algorithm. |
| crate models (`rustls-0.23`, `ring-0.17`, `aws-lc-rs-1`, ...) | Each crate's `rust` facts: what a call into it fixes. |
| `security-facts-1` (concept) | Resolves which calls reach a modeled library. |
| `crypto-inventory-1` (concept) | Classifies each call from its facts, walks its callers for reach, assembles the output, makes the Factory forms. |
| `express-4`, `express-5`, `hono-4`, `next-16` (frameworks) | Their route handlers and server actions, as entry points for reach only. |
| `koa-3` (framework) | Receiver and payload provenance through ordered Koa application and router middleware. This does not establish that a route is mounted or reachable. |
| `src/report.ts` (this package) | The `pqc-report/` files, the summary and the counts. Pure: tested without the engine (`tests/report.test.ts`). |
| `src/embedded-scripts.ts` | `<script>` blocks in `.svelte` and `.vue`: parsed with the TypeScript grammar, matched on literal arguments. Not in the semantic index (coverage: syntactic). |
| `src/commands.ts` | `openssl` and `ssh-keygen` in shell scripts, Dockerfile `RUN`, Makefiles and CI YAML `run:` steps. Distinguishes `openssl x509` inspection/conversion from signing, and `ssh-keygen` fingerprinting from key generation. Also `cosign sign` / `sign-blob` / `attest`, signing `uses:` steps, and GitHub Builder v1 build/bake jobs that can sign from their inputs. Reusable workflow findings do not claim that the job ran or fix its algorithm. Findings with `evidence_level` `command`. |
| `src/helm.ts` | Sprig `genPrivateKey`, `genCA`, `genSelfSignedCert`, `genSignedCert` and the `WithKey` forms in `templates/*.yaml` and `templates/*.tpl`. Sizes from Sprig's `crypto.go`. Findings with `evidence_level` `command`. |

In JavaScript and TypeScript, a function or method of the repository around a modeled crypto call is a wrapper, even when it reads the key
inside instead of taking it as a parameter. Resolved call sites are findings, `via wrapper X at file:line`, linked
to the library call inside. When a forwarded argument supplies the algorithm as a literal or a constant, the
finding uses that algorithm. An unresolved forwarded algorithm stays unresolved at that site; a fixed
algorithm inside the wrapper can still supply the family. Resolved object methods
also work when selected from a factory result or called through a destructured binding. For
`.bind`, a visible bound argument (including one in a returned helper field) must have a semantic
edge to the same wrapper parameter before it supplies evidence. If only the shifted invocation
arguments are known, the unproven bound slots are left unknown. This does not resolve dynamic
dispatch or discover callbacks missing from the call graph. The chain stops at 2 wrappers.
A second function can directly delegate, forward a modeled key or algorithm input, or require
successful verification without returning the crypto result. That last form requires an exact
awaited call, a modeled verification failure contract, and a control-flow proof that no successful
return bypasses failed verification. It is projected at direct imports where rejection propagates;
it does not prove a key family. A guard on a different input, a caller that only forwards the
payload, or a callback registration does not qualify. Key makers, literal JWK types, and local algorithm guards can rule
out an individual caller as symmetric without hiding its public-key or unknown neighbors. Local key
resolvers are followed through their return values: every origin must agree to exclude symmetric-only
calls or report `wrapper.keyKind: "asymmetric"`. Mixed or unresolved results stay unknown. A proven
asymmetric key is not necessarily quantum-vulnerable; its algorithm can still be unknown. The
library call stays in the report but is not counted again when call sites are found.

In Python, a resolved repository function that returns a modeled key can produce a finding at the
caller, linked to the original library call. The Python pass keeps the original observation too.
For `cryptography` X.509 certificate and CSR builders, known setters preserve the builder type
through chains and local assignments; the finding points to `.sign()`, not the constructor.
A signature made with an imported key is separate from the import finding, with the key origin
kept as evidence. A raw RSA signature does not by itself establish JWT signing.
At resolved `subprocess` launchers, direct list/tuple argv can establish `ssh-keygen` or OpenSSL
`genpkey` key generation. Shell strings, arbitrary argv expansion and executable overrides
are not interpreted as direct launches.
The Python pass also follows exact call and argument edges through local wrappers and local
assignments to a returned receiver method. All normal returns must agree on the modeled operation,
receiver provenance and arguments that control the crypto. The model can use the key maker or a
forwarded literal; an unresolved argument stays unknown. Each invocation has its own reach;
an unresolved or local receiver does not inherit the algorithm from another caller.
Explicit model result types carry through chained calls, and a proven `isinstance` guard can narrow
the receiver. Mixed or unresolved returns do not establish a key origin.
For Vault's SSH secrets engine, a POST to the versioned CA configuration endpoint only counts as
key generation with an explicit true JSON generation flag. The modeled `hvac` client method also
counts when it sends the flag by default. Neither case implies the remote request succeeded.

Library coverage is fixed by `docs/security-models/LIBRARIES.md`: npm `crypto` tier 1 and tier 2, SDKs in the `kms` pools, crates.io
`crypto` tier 1 and tier 2 (rule 11: Dev raised the crypto tiers for 2.1), the documented QUIC/WebTransport/gRPC TLS
coverage additions, the PyPI crypto and TLS client models, and the platform
built-ins. Python is a semantic pass. Svelte and Vue inline `<script>` blocks (including Vue `setup` and
`lang="ts"`) use the same crypto models, matched syntactically without cross-file resolution or reach.
The findings point to the original component line and column. The other languages the candidate
scan reads are reported as not covered, with their candidate counts.

## Policy

1. **Managed KMS keys need validation.** The SDK model's table can resolve an exact algorithm identifier, including ML-DSA
   and ML-KEM; known symmetric and HMAC options are excluded from the public-key findings. An SDK operation can identify
   a public-key use (for example, `get_public_key`) without proving what the key ID names. A managed key never becomes
   `confirmable` from the call alone: the actual key and rotation policy are KMS metadata. Generic KMS calls over raw HTTP
   are not modeled.
2. **TLS that code only inherits stays a marker.** A default HTTPS client and similar settings are listed, not reported:
   the code does not choose the key exchange or certificate algorithms, the peer and the platform do. Code that pins or
   relaxes TLS is classified.

What is never silently dropped: a name that looks like crypto and does not resolve is a **lookalike**. A method call whose receiver is a class or interface of this repository did resolve, and is not a lookalike and not a finding. The TypeScript pass follows declared parameters, fields and method returns, plus explicit generic bounds, to modeled imports. A type argument or one branch of a union is not enough. Calls on the same source line are checked separately. A public-key
algorithm identifier outside a classified call is a **marker**; a language without a semantic pass is **not covered**
with its candidate counts; every listed file is scanned or counted as skipped with a reason.

Rust can attribute an SSH public-key export to a cross-file function that explicitly returns
`Result<Vec<russh::keys::PrivateKey>, E>`. It follows the successful result to a `for` element
(including `Arc::new`) or `into_iter().next().ok_or_else(...)?`, then checks
`public_key().to_openssh()`. This does not infer the key's algorithm or match local lookalikes.

## Attribution

Based on [Factory-AI/migrate-post-quantum](https://github.com/Factory-AI/migrate-post-quantum) at `6f636d23` (MIT, see
`LICENSE.migrate-post-quantum`): its candidate line scanner and `crypto-patterns.json` (unchanged, in `scan-crypto-1`),
its findings and coverage-ledger schemas, and its CBOM export (ported into `crypto-inventory-1`). The pinned upstream
validators check the findings and ledger in this package's tests.
