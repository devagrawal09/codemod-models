# Security models: design

Status: round one is built and measured on `dev/security-models`. Written 2026-12-04; the section "What changed during the build" at the end lists where the code differs from this text. Results: [`eval/RESULTS-injection-auth.md`](eval/RESULTS-injection-auth.md), [`eval/RESULTS-pqc.md`](eval/RESULTS-pqc.md). Companion files:
[`ROADMAP.md`](ROADMAP.md), [`LIBRARIES.md`](LIBRARIES.md) (the library list and its data),
[`eval/`](eval) (protocols, repository selection, results).

Everything here is **detection and reporting from code**. No workflow uses the network or AI at run time, none
writes to the target, and none produces an exploit or a proof of concept. A verdict comes from code evidence; what the
code does not show stays `unknown`.

## Open questions for Dev

None of these blocks round one. Each has a pick that is already applied.

| # | Question | Pick (applied) |
| --- | --- | --- |
| 1 | **One package per library and major** (`@codemod-models/pg-8`), like the framework models? Round one needs about 60 small library packages. | Yes. A library's security facts are a `security()` piece of its own model, so a library with a model (drizzle, better-auth) gains the piece and the others get a small new model. |
| 2 | **May every model import the shared vocabulary** `@codemod-models/security-facts-1` (types only)? It is a concept package, not a technology, so I read `model-knows-only-itself` as allowing it without a `builtOn` entry. | Yes, `import type` only. If the checker should forbid it, the types can be copied into each model (they are structural). |
| 3 | **Rank by downloads or by direct dependents?** Downloads put transitive packages (`jwa`, `cross-spawn`, `glob`) above libraries that applications call (`@noble/curves` is 9th, `passport` 9th, `sequelize` and `mongoose` miss the cut). | Downloads, as decided. deps.dev has direct-dependent counts for all three ecosystems if you want the other ranking; the rule and the generator stay the same. |
| 4 | **Version mismatch in an audit.** A framework model throws when package.json declares another major. An audit that throws on an old `pg` reports nothing. | Library `security()` pieces never throw on version. The finding carries `modeledFor` and `declared`, and a mismatch lowers the verdict to `needs_review`. |
| 5 | **Tier sizes.** Tier 1 is the top 10 of each pool. Round one models all 10 for `crypto`, `kms`, `sql`, `auth` and the top 5 elsewhere. | As stated in `LIBRARIES.md`. Raising a tier is a commit to that file, never a reaction to a test repository. |
| 6 | **The old PQC tables.** Libraries the battle test added from its five targets (octokit, better-auth plugins, openid-client, tuf-js, pkijs, `@peculiar/*`, minisign crates, the Azure Key Vault REST shape in Rust) are below the cut or are not a library API. | Dropped from the workflow. The scores on the five old targets go down where they depended on them; the before/after table shows it. `better-auth-1` may gain a crypto piece later because that model exists. |
| 8 | **A resolver defect found by the PQC development set.** A class field declared without a value and assigned in the constructor (`this.signer = createSign(...)`) is not followed to the assignment. Fixing it changes all three workflows, so it was left for the next round. | Fix it at the start of round two, then score on new held-out repositories. |
| 9 | **The crates.io cut.** Tier 1 by downloads is TLS and trait crates (`rustls`, `ring`, `signature`, `spki`, `pkcs8`); the crates applications call for signatures (`ed25519-dalek`, `rsa`, `jsonwebtoken`, `p256`) are below it, and Rust recall on the old targets fell to near zero. | Kept as decided. This is the strongest case for ranking by direct dependents (question 3). |
| 10 | **Answered in round two.** The checker has a `library` kind (`dev/model-rules` @ `7f9a08c`): a library is matched only on module specifiers, with optional `"modules"` globs. Library models are `"kind": "library"`, and `node-24` and `validator-13` have their plain names back. | — | — |
| 7 | **Tests without `codemod/testing`.** This worktree has no `codemod` npm package, so model tests here run the 2.1 CLI on fixture folders (`node --test`, `CODEMOD_BIN`). | Kept until the npm package is linked; the test bodies do not change, only the harness. |

## Layers

```
workflow        packages/<name>/workflow.ts          combines models for one use case; the only place that
  │                                                  knows several technologies at once; commits or returns
  ├── concept   packages/<concept>/<major>           generic analyses and output formats; no library or
  │                                                  framework knowledge
  ├── framework packages/<framework>/<major>         its own sources, entry points, guard slots and sinks
  ├── library   packages/<library>/<major>           what its own API calls do: sink, sanitizer, crypto
  │                                                  operation, guard, sensitive action, config switch
  └── tool      packages/docker/1 …                  file formats and tools (unchanged)
```

Rules, all from Dev's decisions, enforced by `tools/check-models` where it has a rule:

- **Models know only themselves.** A framework model describes its own request objects, routes and middleware slots.
  A library model describes its own exports. Neither names another technology. `builtOn` in
  `codemod-models-check.json` lists the models a technology is really built on (TanStack Start on TanStack Router);
  only those may be imported, and cycles stay forbidden.
- **Concept models are generic.** They take facts as arguments. They hold standards (JWA names, Web Crypto algorithm
  names, named curves, CycloneDX, SARIF) and verdict logic, and no library or framework name.
- **Workflows combine.** Which libraries and frameworks an audit knows is the import list at the top of its
  `workflow.ts`. A workflow is one flat package `packages/<name>/` (`"kind": "workflow"`), one `workflow.ts`, TSDoc
  comments only, no helper source files, imports only `codemod/*` and `@codemod-models/*`, model calls inside steps.
- **Pieces return facts.** No security piece writes a file or commits. The audits are read-only: the result is the
  workflow's return value (`run_finished.output`), and the concept model formats it.
- 2.1 module layout; package-manager logic only through `codemod/deps`; no formatter calls.

Each package has `codemod-models-check.json`:

```json
{ "kind": "library", "builtOn": [] }
```

## Packages

| Kind | Package | Dir | Holds |
| --- | --- | --- | --- |
| concept | `@codemod-models/security-facts-1` | `packages/security-facts/1` | the shared vocabulary (types below), the generic API-call resolver, value tracing, the finding and coverage-ledger schema, SARIF |
| concept | `@codemod-models/crypto-inventory-1` | `packages/crypto-inventory/1` | public-key inventory: classification from `CryptoOp` facts, PQC verdicts, upstream-schema findings, coverage ledger, CycloneDX CBOM |
| concept | `@codemod-models/taint-1` | `packages/taint/1` | source → sink flows without a sanitizer, over `dataflow` |
| concept | `@codemod-models/auth-reach-1` | `packages/auth-reach/1` | entry point → sensitive action without a guard, over `callGraph` |
| framework | `express-4`, `express-5`, `hono-4`, `next-16` | existing | gain a `security()` piece (round one) |
| library | `node-24`, `web-platform-1` | `packages/node/24`, `packages/web-platform/1` | platform built-ins: `node:child_process`, `node:fs`, `node:crypto`, `node:http(s)`, `node:tls`; `fetch`, Web Crypto |
| library | one per tier-1 library, e.g. `pg-8`, `jose-6`, `jsonwebtoken-9`, `execa-9`, `axios-1` | `packages/<library>/<major>` | a `security()` piece |
| library | `rust-std-1`, `ring-0.17`, `rustls-0.23`, … | `packages/<crate>/<version>` | Rust crypto facts (round one: crates.io `crypto` tier 1) |
| workflow | `@codemod-models/pqc-audit` | `packages/pqc-audit` | public-key inventory with PQC verdicts |
| workflow | `@codemod-models/taint-injection` | `packages/taint-injection` | SQL, command, path traversal and SSRF flows |
| workflow | `@codemod-models/auth-reach-audit` | `packages/auth-reach-audit` | routes that reach a sensitive action without a guard |

A scoped npm name drops the `@` and joins with `-`: `@aws-sdk/client-kms` is `packages/aws-sdk-client-kms/3`,
`@codemod-models/aws-sdk-client-kms-3`.

## The shared vocabulary (`security-facts-1`)

Plain data, JSON-safe unless it holds a node. Models return these; concept models take them.

```ts
/** Where a library's API is: its modules, and which majors the facts were written for. */
interface LibraryId { name: string; ecosystem: "npm" | "pypi" | "crates" | "platform"; modules: string[]; modeledFor: string }

/**
 * An API of a library, as a path from a module's exports. `()` means "the value that call or `new`
 * returns", so a method of a value is written after it:
 *   "exec"                 the export `exec`
 *   "subtle.sign"          a member of an export
 *   "Pool().query"         `query` on a value `new Pool()` / `Pool()` made
 *   "default().raw"        a method on what the default export returns
 * Rust uses `::` and `.`: "VerifyingKey::from_bytes", "VerifyingKey.verify".
 * `types` names the declared types a receiver may have when no call made it in reach
 * (`db: Pool` as a parameter): { "Pool().query": ["Pool", "PoolClient"] }.
 */
type Api = string;

/** One argument of a call: by position, and optionally a property of an options object there. */
type Arg = number | { arg: number; option: string | string[] } | { chain: string; arg: number; option?: string };

interface Sink {
  api: Api;
  kind: "sql" | "nosql" | "command" | "path" | "url" | "html" | "code" | "redirect" | "deserialize" | "log";
  /** The arguments that must not hold untrusted input. Other arguments (bound parameters) are safe. */
  args: Arg[];
  /** How the value is interpreted, when one API has several: a shell string or an argv program. */
  variant?: "shell" | "argv" | "raw" | "identifier";
  /** An option that turns the call into this sink (`spawn(..., { shell: true })`). */
  when?: { arg: Arg; equals: string | boolean };
  note?: string;
}

interface Sanitizer { api: Api; for: Sink["kind"][]; /** Which argument comes out clean, default 0. */ arg?: number; note?: string }

interface SensitiveAction {
  api: Api;
  kind: "db-write" | "db-delete" | "db-read" | "db-raw" | "exec" | "fs-write" | "fs-delete" | "payment" | "email" | "outbound-request" | "secret-read" | "queue" | "admin";
  /** For `db-raw`: the argument holding the statement, so a literal `INSERT`/`UPDATE`/`DELETE` decides. */
  statement?: Arg;
}

/**
 * Values a library adds to a framework's request (added after round two, for upload middleware). `fields` is the
 * table with no options; each option rule that holds overrides it, later rules last. A field may come from a
 * function in the options: `FieldCallback` says which parameter is the file and which calls back with the value.
 */
type FieldOwner = "client" | "client-name" | "server" | "absent";
interface FieldCallback { fn: Arg; file: number; done: number; result: number; otherwise: FieldOwner }
interface RequestFields {
  api: Api;                     // the call that makes the middleware: "default" for multer(options)
  under: string[];              // request members the fields appear under: ["file", "files"]
  fields: Record<string, FieldOwner>;
  options?: { arg: Arg; is?: Api; equals?: string | boolean; fields: Record<string, FieldOwner | FieldCallback[]> }[];
}

/**
 * A guard a library offers.
 *  - "middleware": the call returns a function that rejects unauthenticated requests when it runs before a handler
 *  - "check": calling it rejects by itself (throws, redirects, ends the response)
 *  - "identity": it returns who is calling, or nothing; a guard only when the code rejects on nothing
 */
interface GuardApi { api: Api; as: "middleware" | "check" | "identity"; proves: "authentication" | "authorization" | "csrf" | "rate-limit"; note?: string }

/** A public-key (or explicitly out-of-scope) cryptographic operation. See "Crypto operations". */
interface CryptoOp { api: Api; operation: Operation; function?: CryptoFunction; protocol?: string; scope?: "public-key" | "symmetric"; algorithm?: AlgorithmRule[]; keySize?: Arg; curve?: Arg; key?: Arg; payload?: Arg; note?: string }

/** A setting that changes a security property: `rejectUnauthorized: false`, `origin: "*"`, `httpOnly: false`. */
interface ConfigSwitch { api: Api; arg: Arg; concern: "tls-verify" | "tls-version" | "cors" | "cookie-flag" | "csrf" | "jwt-verify" | "headers"; unsafe: (string | boolean | number | null)[] | "absent"; note?: string }

/** What a library model's `security()` returns. Every list may be empty; `none` says why when all are. */
interface LibrarySecurity {
  library: LibraryId;
  types?: Record<Api, string[]>;
  sinks?: Sink[]; sanitizers?: Sanitizer[]; actions?: SensitiveAction[]; guards?: GuardApi[];
  crypto?: CryptoOp[]; switches?: ConfigSwitch[];
  requestFields?: RequestFields[];
  none?: string;
}
```

Framework models answer with nodes, because their APIs hang off parameters (`req`, `c`, `request`) and file
conventions, not off imports:

```ts
/** What a framework model's `security()` returns: finders over a parsed file. */
interface FrameworkSecurity {
  framework: LibraryId;
  /** Expressions that hold untrusted input: `req.query`, `c.req.param("id")`, `await request.json()`. */
  sources(root: SgNode): SourceHit[];
  /** Functions the framework calls from outside, with what runs before each. */
  entryPoints(root: SgNode): EntryPointHit[];
  /** Calls through the framework's own objects that are sinks: `res.sendFile(p)`, `res.redirect(u)`, `c.html(s)`. */
  sinks(root: SgNode): SinkHit[];
  /** What a function reads that identifies the caller, and how it can refuse: the shape of a hand-written guard. */
  guardShape(fn: SgNode): { reads: CredentialRead[]; rejects: Rejection[] };
  /** Guards the framework itself ships (`hono/jwt`, `hono/basic-auth`), as library guards are. */
  guards?: GuardApi[];
  /** Rules for `entryPoints(lang, { rules })` of `codemod/semantic`, when file conventions decide (Next.js). */
  entryPointRules?: EntryPointRule[];
}

interface SourceHit { node: SgNode; kind: "query" | "params" | "body" | "headers" | "cookies" | "form" | "url" | "file" | "search-params"; label: string }
interface EntryPointHit {
  /** The handler function. */
  node: SgNode;
  kind: "http" | "action" | "page" | "rpc" | "middleware";
  /** "GET /users/:id", "action app/actions.ts#deleteUser". */
  label: string;
  method?: string; path?: string;
  /** What runs before the handler for this request, in order: middleware, wrappers, layout guards. */
  before: { node: SgNode; label: string; scope: "route" | "router" | "app" | "file" }[];
}
interface SinkHit { call: SgNode; kind: Sink["kind"]; args: SgNode[]; api: string; variant?: Sink["variant"] }
interface CredentialRead { node: SgNode; what: "authorization-header" | "cookie" | "session" | "user" | "api-key-header" | "token-param" }
interface Rejection { node: SgNode; how: "status-401" | "status-403" | "redirect" | "throw" | "next-error" | "not-found" }
```

How each side stays inside its own knowledge:

- Express knows `req.query` is input and that `app.use(fn)` runs `fn` before later routes. It does not know that
  `fn` came from `passport`. The `passport` model knows `authenticate()` returns a rejecting middleware. It does not
  know Express. The workflow hands both to `auth-reach-1`, which matches the `before` node against the guard API.
- `pg` knows `Pool().query(text, values)` runs `text` as SQL and binds `values`. It knows nothing about where a
  string comes from. `taint-1` connects a framework source to that argument.

### Generic pieces in `security-facts-1`

```ts
securityFacts().apiCalls(root, libraries, { language })   // ApiHit[]: every call, `new` or passed-as-value reference that resolves
                                                           // to a listed module's export: through aliases, namespace and default
                                                           // imports, require, dynamic import, promisify, repository barrels,
                                                           // and methods of values (origin by dataflow, then declared type)
securityFacts().sinkHits(root, libraries, frameworks)      // SinkHit[] from library Sink facts and framework sinks
securityFacts().traceValue(node)                           // literal | const | dataflow | ambiguous | unresolved, with hops
securityFacts().unmodeled(root, known)                     // imports of packages no model in `known` covers (for the ledger)
securityFacts().ledger(parts)                              // the coverage ledger every audit returns (below)
securityFacts().sarif(findings, tool)                      // SARIF 2.1.0
```

`apiCalls` is the port of the battle-tested resolver from the PQC prototype (`resolveIdent`, `resolveCall`,
`originCall`), with the library table taken out: it now takes `LibrarySecurity[]`.

### What every audit returns

```ts
interface AuditOutput {
  schema: "security-audit/1";
  audit: "pqc" | "taint-injection" | "auth-reach";
  scope: { name: string; unit: string };
  findings: Finding[];
  /** Looked at, not reported: sanitized flows, guarded routes, rejected lookalikes. With the reason. */
  cleared: Cleared[];
  /** Could not be decided from code: listed, never dropped. */
  unknown: Unknown[];
  coverage: Ledger;
}
interface Finding { id: string; rule: string; verdict: Verdict; file: string; line: number; message: string; evidence: Evidence[]; library?: string; modeledFor?: string; declared?: string }
interface Evidence { file: string; line: number; role: "source" | "hop" | "sink" | "entry-point" | "guard" | "action" | "call" | "definition" | "value"; note: string; by: "symbols" | "dataflow" | "callGraph" | "entryPoints" | "types" | "syntax" }
interface Ledger {
  files: { listed: number; scanned: number; skipped: Record<string, { count: number; sample: string[] }> };
  languages: { covered: string[]; notCovered: { language: string; files: number }[] };
  models: { used: string[]; notModeled: { module: string; ecosystem: string; files: number; sample: { file: string; line: number }[] }[] };
  lookups: Record<string, Record<string, number>>;
  limits: string[];
}
```

Three properties hold for every audit, and tests check each:

1. **Nothing is silently dropped.** Every listed file is scanned or counted as skipped with a reason. A language with
   no pass, an import no model covers, and a flow that hit a crawl limit each appear in the ledger.
2. **Evidence names its lookup.** Each evidence line says which lookup produced it (`by`). A syntax fallback is labeled.
3. **No text from the target.** Output holds paths, lines, identifier names and allowlisted public identifiers
   (algorithm names, route paths). Never string contents, never key or secret files (listed by name, not opened).

## Crypto operations (library side) and the crypto inventory (concept side)

A library states how each API fixes its algorithm; the concept model does the reading.

```ts
type AlgorithmRule =
  | { fixed: Asset }                                   // the API fixes it: tweetnacl `sign` is Ed25519
  | { from: Arg; names: Vocabulary; list?: true }      // an identifier in code: `{ algorithm: "RS256" }`, an allow-list
  | { fromKey: true }                                  // the key decides: follow it to a key generation in code, or a key-type guard
  | { protocol: Asset; why: string }                   // fixed by an outside protocol, not by this repository's code
  | { absent: Arg[]; default: Asset | "symmetric"; note?: string }; // library default, only when none of those arguments is passed
                                                          // if those arguments are not the algorithm arguments, it fills a missing size or curve once the family matches; it does not choose the family
type Vocabulary = "jwa" | "webcrypto" | "node-key-type" | "curve" | Record<string, Asset | "symmetric">;
interface Asset { family: string; algorithm: string; parameters?: string; key_bits: number | null; function?: CryptoFunction }
```

`"jwa"`, `"webcrypto"`, `"curve"` are standards and live in `crypto-inventory-1`. A vocabulary only one library
uses (AWS KMS algorithm specs, Node's key type names, ring's algorithm constants) is a table in that library's model.

`crypto-inventory-1`:

```ts
cryptoInventory().candidates(path, text)            // upstream line patterns: places to read, never findings
cryptoInventory().commandLines(path, text)          // openssl / ssh-keygen / gpg … in scripts and CI (text match, labeled)
cryptoInventory().scan(root, libraries, { language })
   // { uses, lookalikes, markers, headers }: each API hit classified by its CryptoOp rules
cryptoInventory().scanRust(root, libraries, reexports)
cryptoInventory().assemble(parts)                   // the pqc-audit/2 output: observations + coverage
cryptoInventory().findings(output, review?)         // upstream-schema findings.json
cryptoInventory().coverageLedger(output)            // upstream-schema coverage-ledger.json
cryptoInventory().cbom(output)                      // CycloneDX 1.6
```

Verdicts (unchanged from the battle test, now owned by the concept):

| Proposed | Meaning |
| --- | --- |
| `confirmable` | code fixes family, algorithm and key size; becomes `confirmed` only with a human review overlay |
| `needs_validation` | the algorithm or size is not in code (config, key material, library default, a parameter) |
| `rejected` | the name resolves to repository code or a built-in, not a crypto library |
| `out_of_scope` | hash, MAC, symmetric or random API |

Kept from upstream: the MIT attribution (`LICENSE.migrate-post-quantum`), `crypto-patterns.json` unchanged, and the
pinned validators, which run in the workflow package's tests against the findings and ledger the concept writes.
Both scope policies stay: an exact public-key identifier sent to a KMS is `needs_validation` (now a
`{ from, names }` rule in each KMS SDK's model), and inherited TLS stays a marker.

## Taint (`taint-1`)

```ts
taint().flows(root, { sources, sinks, sanitizers, language, maxDepth })
  // per sink hit in this file: crawl [dataflow.sources, dataflow.returns] backward from each dangerous argument
  // → Flow[] { sink, verdict, source?, path, through }
```

For each sink argument, the backward crawl crosses functions and files. A reached node is a source when a
framework's `sources()` returns it (asked per file the crawl enters, cached). The path from that source to the sink
is the evidence.

| Verdict | When |
| --- | --- |
| `tainted` | a source reaches the argument and no sanitizer for the sink's kind is on the path |
| `sanitized` | a sanitizer for the kind is on every path (reported under `cleared`) |
| `needs_review` | the path passes through a call the analysis cannot see into (an unresolved or unmodeled function), or a version mismatch |
| `unknown` | the crawl ended at a boundary that is not a source (a parameter with no caller, an import, a global), or hit its limit |
| no record | the argument is a literal, or built only from literals |

Rules: `sql-injection`, `nosql-injection` (later), `command-injection`, `path-traversal`, `ssrf`. A sink's `args`
decide what is dangerous, so `pool.query("… $1", [name])` is not a finding and `pool.query("… " + name)` is.
Generic sanitizers that are part of the language (numeric coercion, `encodeURIComponent` for a URL component) are
in the platform models, not in the concept.

## Auth reach (`auth-reach-1`)

```ts
authReach().reach(entry, { actions, guards, frameworks, language, maxDepth })
  // from one entry point: crawl callGraph.callees → the sensitive actions it reaches
  // → Reach[] { entry, action, verdict, guard?, path, why }
```

| Verdict | When |
| --- | --- |
| `unguarded` | the entry point reaches a sensitive action, nothing runs before it, and no function on the path reads a credential |
| `guarded` | a library guard (`middleware` or `check`) runs before the action, or an `identity` read is followed by a rejection, or a `before` function has the framework's guard shape (reads a credential and can reject) |
| `needs_review` | something runs before the handler that no model classifies and that has no guard shape; or the only guard proves authentication where the action is `admin` |
| `unknown` | the call graph ends before the action (dynamic dispatch, an unresolved callee) |

Default sensitive kinds: `db-write`, `db-delete`, `db-raw` with a writing statement, `exec`, `fs-write`,
`fs-delete`, `payment`, `email`, `admin`. `--param reads=true` adds `db-read` and `secret-read`.
An entry point with no sensitive action is counted, not reported.

## How it avoids overfitting

1. **The library list is fixed from usage data before any evaluation repository is chosen** (`LIBRARIES.md`, its
   generator and data are committed first; the commit order is the proof).
2. **A library's facts come from its documentation and types**, written by someone who has not seen the evaluation
   repositories' use of it. Each fact has a test on a small fixture of the documented call shape.
3. **No name lists decide.** The prototype's "broad op" regex (API names collected from five targets) is gone. A call
   into a modeled library that no fact covers is listed as `not in the model's API table`, with the export name.
4. **No repository-specific logic**, and no logic for one target's code shape (the Rust Key Vault REST matcher is
   dropped).
5. **Generic analysis is generic**: the concept models take facts as arguments and cannot name a library.
   `model-knows-only-itself` checks it.
6. **Development set and held-out set are separate** (below). Fixes may come only from the development set and the
   models' own tests. A held-out repository is scored once, after the workflow commit is frozen.

## Evaluation plan

Protocols are in [`eval/`](eval). The same shape for all three workflows:

- **Blind keys.** A labeler gets a pinned clone and the protocol. They never see a model, a workflow, a pattern or
  an output. The key is committed before the workflow is scored on that repository, and never edited afterwards;
  disagreements are adjudicated in a separate file with a reason, and the raw score is the headline.
- **Frozen before scoring.** The workflow commit is recorded before the first held-out run. Changes after that are a
  new round and get a new held-out repository.
- **Blind mutation suites.** Small cases written from the protocol by an author who has not seen the workflow:
  base case × alias, const in another file, helper, barrel, lookalike, sanitizer present, guard present / absent /
  in the wrong place. Expectations come from reading the case. The first run is the measurement; after fixes the
  suite is a regression guard and says so.
- **Negatives.** Repositories and cases with tempting names and nothing to report.
- **Safety.** Targets unchanged (HEAD, status, mtimes), two runs identical, no target text in the output.

Repository selection rules, written before any search was run:

| Set | Rule |
| --- | --- |
| PQC held-out (2) | GitHub search, most stars first, one TypeScript/JavaScript and one Rust. Queries: `topic:<t> language:<L>` for `t` in `jwt, oauth2, oidc, webauthn, saml, acme, sigstore, e2ee, ssh, x509, tls`; the union is ranked by stars. Take the first that is not a fork, not archived, pushed within 24 months, at most 30 MB, has an OSI license, is not one of the five battle-test targets or their organizations, and is not itself a library in `LIBRARIES.md` or a framework with a model. |
| Taint and auth reach held-out (3) | Web applications on a round-one framework (Express 4/5, Hono 4). (a) One deliberately vulnerable application: `vulnerable in:name,description,topics express` for JavaScript and TypeScript, most stars first. (b) One ordinary Express application: `topic:express` + `topic:expressjs`. (c) One ordinary Hono application: `topic:hono`. Same filters as above, plus: its `package.json` depends on the framework, it is not a published library (no `exports`/`main` aimed at consumers), not a tutorial list or a generator, and it registers at least one route. |
| Development set | The five battle-test targets (PQC), the models' fixtures, and the mutation suites after their first run. |

The search results, the candidates rejected and why, and the pinned commits are recorded in `eval/SELECTION.md`
when the searches run. Next.js is covered in round one by model tests and the mutation suite only; a Next.js
held-out repository is in the roadmap.

Scores reported per workflow: recall and precision against the raw key at file ± 3 lines, verdict agreement on
matched entries, over-claims (the workflow says decided, the key says not) separately from under-claims, and what
happened to every positive it did not report (listed as unknown, listed as not modeled, missed). The
**held-out raw score is the headline**; adjudicated and development-set numbers are reported next to it and labeled.

## Python and Rust

The vocabulary is language-neutral: `Api` paths, `Arg` selectors (keyword arguments are `option` names) and the
concept models' crawls use `dataflow("python")` and `callGraph("rust")` the same way. What each needs:

| | Python | Rust |
| --- | --- | --- |
| Resolver | imports and `from … import` through `symbols("python")`; receivers by `types("python")` (ty) | `use` trees and `pub use` barrels (ported from the PQC prototype), receivers by `types("rust")` with labeled syntax fallbacks |
| Framework models to add | Flask, Django, FastAPI (none exists yet; `pydantic` and `sqlalchemy` models do) | `axum-0.7`/`0.8` exist and gain `security()`: extractors are the sources, layers the guard slots |
| Round one | lists only (`LIBRARIES.md`); a Python file is reported as not covered | crypto inventory only (crates.io `crypto` tier 1) |

## Model tests

Each `security()` piece has `tests/security.test.ts`: one fixture per fact with the documented call shape, an
aliased or re-exported form, and a lookalike that must not match. Concept models have tests per verdict. Workflows
have end-to-end tests on small fixture repositories, the three "nothing dropped / evidence names its lookup / no
target text" properties, and (PQC) the upstream validators.

## What changed during the build

- **Packages.** The Node.js built-ins are `@codemod-models/node-24` and validator.js is `validator-13` (see open question 10). The language built-ins (`Number`, string methods) are `ecmascript-2025`. The upstream candidate scanner and the crypto command-line reader are tool models, `scan-crypto-1` and `crypto-cli-1`.
- **Vocabulary additions** (`security-facts-1/src/types.ts` is the reference): `Check` (a call used in a condition, such as `isPathInside`), `Propagator`, `callbacks` (what a function passed to an API receives, such as a transaction client), `inert`, `Sink.unless`, `*` segments in an API path, `CryptoOp.managed` (a key held by a KMS), the `fromMaker` algorithm rule, and `RustCrate` facts for crates. A framework's own imports (`hono/jwt`) are a `library` field on `FrameworkSecurity`, not a `guards` list. A `SourceHit` may be a container (`req`, `c`) with the members that are input.
- **Workflows build their model lists inside the step callback.** The engine rejects a module-level function of `workflow.ts` that reaches a model, so the list of libraries is written out in the `forEachFile` callback.
- **Express `inferApps`.** The audits read routes registered on an `app` that arrives as a parameter; such a route is never called unguarded, because what the app runs first is not in reach.
- **Verdicts added.** Taint has `needs_review` for a flow with a check on the value before the sink. Auth reach has `no-action`, listed under `noAction` in the output.
- **Library facts were unreviewed in round one**; round two checked them (below).
- **Model tests** run the 2.1 CLI on fixture folders (`CODEMOD_BIN`). `node-24`, `ecmascript-2025`, `web-platform-1`, `taint-1`, `auth-reach-1` and the framework `security()` pieces have no test of their own yet; they are exercised by the two mutation suites, which live outside the repository.

## What changed in round two

- **The library list ranks by direct dependents and downloads**, dependents counted twice (`LIBRARIES.md`, `data/make-libraries.mjs`).
- **Every listed library's facts were checked against its published package at a pinned version**: type declarations, source and README, and offline probes for sanitizers and checks. Records, per model and per fact group, are in `verification/*.json`: 139 model records, 24 unchanged, 113 corrected or new, 2 that could not be checked (`drizzle` 1, not published as latest; Express 4's request table, checked only against Express 5). The probes removed sanitizer claims that were wrong: `ip`'s checks (both majors), `path.basename` and `path.extname`, and `encodeURIComponent` for paths.
- **One model per library and major, at the latest major and at the most-used major.** Checking at the latest major alone made the models wrong for most code: for 35 listed npm libraries another major has the most downloads (`data/major-usage.json`, `data/most-used-majors.json`). Each of those has a second package. A workflow reads the target's `package.json` files (`securityFacts().manifest`, `declaredFor`) and picks, per file, the modeled major the nearest manifest declares (`modeledMajor`: the lowest modeled major at or above the declared one; the most-used major when nothing is declared). Rust models are still chosen by crate name only.
- **Resolver**: class fields set in constructors are followed into other methods; a value passed as a parameter is followed to its callers; a CommonJS module's exports (`module.exports = x`, `module.exports = { x }`, `exports.x`) are followed; a method on the result of calling an imported value is reached (`knex(table).whereRaw`, `new Model(data).save()`).
- **Auth reach**: Express apps passed to another file's function, handler arrays by name and wrapped controllers are read. `authPackages` (the workflow's list of auth libraries) decides what an unmodeled middleware is: from any other package it is not a guard; from an auth library with no model the route is `needs_review`, and so is a handler that calls into one before its action.
- **Request fields a library creates (after round two, `multer-2`).** Sources came only from framework models, so a
  field an upload middleware puts on `req.file` was input whoever chose it: `req.file.path` read as a stranger's path
  even when multer picks a random name. The smallest generic addition is one more fact on `LibrarySecurity`,
  `requestFields`: the call that makes the middleware, the request members the fields appear under (`file`, `files`),
  and a table of who decides each field (`FieldOwner`: `client`, `client-name`, `server`, `absent`), overridden by
  option rules (`dest` present; `storage` holding this library's `diskStorage()`; `preservePath: true`). A rule may say
  a field comes from a function in the options (`FieldCallback`: which parameter is the file, which calls back with the
  value); the taint concept reads that function as an ordinary flow from the file's sender fields to the value handed
  back. The framework model is unchanged (it still says `req.file` is input); the library says which fields under it
  are not. `taint().requestFields(root, ctx)` reads each configuration; the workflow merges them over the repository,
  worst first, and passes the result to `flows()` as `fields`. Why not a source list on the library: a library cannot
  name the framework's request object, and the question is not "is this input" but "which part of the framework's
  input does the server decide". Limits: owners are merged over the whole repository, not matched to the route that
  runs each configuration; a destructured `({ file })` source is not split into fields.
- **New taint verdict reasons.** `Flow.basis` records what a `needs_review` or `sanitized` verdict rests on when no
  model's sanitizer decides it: `server-field` (cleared: every configuration sets the field on the server), `name` (a
  `client-name` field in a path: it stays in its folder but can name any file there), `field` (a configuration builds
  the field through a function with a check), `allow-list`, `check`, `opaque`.
- **Allow-list replace, recognized generically.** `x.replace(/[^allowed]/g, "_")` (or `replaceAll`) with one negated
  class, the `g` flag and a literal replacement with no separator and no `$`: when the class can match neither `/`, `\`
  nor `.`, it is a path sanitizer; when it keeps `.`, no separator survives but the whole value can still be `..`, so it
  is `needs_review` (a check runs, not sure it is enough), unless the value is then joined (`+`, a template) to literal
  text with a character other than `.` and no separator, with no `split`/`slice`/`replace` after that could cut it out
  again. Read in the concept, not in a library model: it is language behavior. The class is tested with the regex
  engine itself, so ranges and escapes (`\w`, `!-~`) are read exactly.
- **Per-function flow summaries (after round two).** The taint step reads what a function of the repository does to a
  value it passes through: cleaners on every path or some paths, tests that end it early, sinks inside it. Facts in
  `taint-1/src/summary.ts`, meaning from the library models; the shape is proposed as an engine API in
  [`FLOW-SUMMARY.md`](FLOW-SUMMARY.md). A character-class `replace` is also read for command sinks (an allow-list
  with no whitespace and no shell metacharacter) and as a deny-list for paths (a class that removes `/` and `\`).
- **PyPI crypto tier 1 (for 2.1's Python pass).** `cryptography-51`, `pyjwt-2`, `google-auth-2`, `pycryptodome-4`,
  `paramiko-5`, `bcrypt-5`, `pynacl-1`, `pyopenssl-26`, `itsdangerous-2`, `python-jose-3`, listed for the port as
  `pyModels` in `pqc-audit/src/py-models.ts` (no Python pass reads them yet). Tier 2 of the same pool
  (rule 11, for 2.1) adds `passlib-1`, `authlib-1`, `rsa-4`, `pycryptodomex-3`, `oauthlib-4`, `ecdsa-0.19`, `asyncssh-2`,
  `webauthn-3`, `acme-5`, `pgpy-0.6`, `fido2-2`, `signxml-5`,
  `eth-keys-0.8`, `coincurve-21`, `ed25519-1`, `josepy-2`, `jwcrypto-1`, `python-gnupg-0.5`,
  `asn1crypto-1`, `eth-account-0.14`, `sigstore-4`, `oscrypto-1`, `python3-saml-1`, `pysaml2-7`,
  `m2crypto-0.51`, `securesystemslib-1`,
  `liboqs-python-0.16`, `pqcrypto-1`, `tuf-7`, `certvalidator-0.11` and `tlslite-ng-0.8`, appended to
  that list. Python conventions, in
  `security-facts-1/src/types.ts`: an `Arg` is a parameter by name and position (`{ arg: 1, option: "key_size" }`,
  `arg: -1` for keyword-only, an option list walks into a dict literal); an `Api` path is the import path without its
  top-level name (`hazmat.primitives.asymmetric.rsa.generate_private_key`); a key class's method is written on the
  class (for a declared type) and on each call that makes a key (for `fromMaker`). One new algorithm rule, `{ absent,
  default }`: a library default that applies only when the argument is not passed (PyJWT signs HS256, paramiko's
  `ECDSAKey.generate()` is P-256). Each model's tests check every Api path against the wheel's public surface
  (`verification/py-surface.py` → `tests/surface.json`); the record is `verification/pypi-crypto.json`.
- **What round two's evaluation says** (`eval/RESULTS-round2.md`): on repositories chosen by rule and labeled blind, the application audits miss almost everything (injection 1 of 34 flows, auth reach 7 of 63 unguarded routes, 64% of routes found) while staying quiet (1 false alarm on 307 guarded routes). The misses are libraries below the list's cut, routes the framework models do not find, and actions behind the repository's own data layer. The design holds together; its coverage is far from useful on real applications.

