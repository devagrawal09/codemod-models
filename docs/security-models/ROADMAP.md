# Security models: roadmap

Order follows what each phase unlocks, not size. Every phase ships the same way: facts in the models that own
them, generic logic in a concept model, one short `workflow.ts`, blind keys on held-out repositories chosen by a
rule written first. Library coverage for each phase is the tier-1 list in [`LIBRARIES.md`](LIBRARIES.md) for the
pools it names; a phase may raise a tier only by a commit to that file.

## Phase 1 (this round): the vocabulary and three workflows

| Piece | What |
| --- | --- |
| `security-facts-1` | vocabulary, API-call resolver, value tracing, ledger, SARIF |
| `crypto-inventory-1` + `pqc-audit` | the PQC audit restructured onto library models: npm `crypto` and `kms` tier 1, crates.io `crypto` tier 1, Node and Web Crypto built-ins. Upstream attribution, patterns and validators kept |
| `taint-1` + `taint-injection` | SQL injection, command injection, path traversal, SSRF. npm `sql` tier 1; top 5 of `command`, `path`, `http-client`; their sanitizer pools |
| `auth-reach-1` + `auth-reach-audit` | routes that reach a sensitive action without a guard. npm `auth` tier 1; actions from `sql`, top 5 of `nosql` and `sensitive-action`, platform `exec` and file writes |
| Framework pieces | `security()` on `express-4`, `express-5`, `hono-4`, `next-16` |
| Evaluation | PQC: old harness before/after, 2 new held-out repositories. Taint and auth reach: 3 held-out repositories, blind mutation suites |

JavaScript and TypeScript only, except the Rust crypto inventory. Python is reported as not covered.

## Phase 2: finish the injection family and the frameworks people run

- **XSS and HTML sinks** (`html` pool: template engines, `dangerouslySetInnerHTML`, `innerHTML`, `res.send` of
  input) with the sanitizer libraries (`dompurify`, `sanitize-html`, `escape-html`). Framework pieces say which
  response calls escape.
- **Open redirects** (`res.redirect`, `Response.redirect`, `redirect()` of Next.js and Remix): a framework sink
  with an allow-list sanitizer shape (same-origin check, a literal map).
- **NoSQL injection** (`nosql` tier 1: operator objects built from input) and **code evaluation**
  (`eval`, `Function`, `node:vm`, the `code-eval` pool).
- **Insecure deserialization** (`deserialize` kind: YAML `load` with unsafe schemas, `node-serialize`, Python
  `pickle`, Rust `bincode` on input).
- **Framework pieces** for `next-15`, `remix-2`, `react-router-7`, `tanstack-start-1` (server functions are entry
  points), `orpc-1/2` (procedures and middleware), `axum-0.7/0.8` (extractors and layers), `better-auth-1`
  (guards and its own crypto).
- **Types on, when present**: `types("typescript")` resolves receivers the dataflow cannot (`db: Pool` from a
  DI container). Opt-in, reported in the ledger, never needed for a run to succeed.
- Raise `command`, `path`, `http-client`, `nosql`, `sensitive-action` to the full tier 1.
- A Next.js held-out repository for taint and auth reach.

## Phase 3: configuration and secrets

- **Misconfiguration** (`misconfig-1`, from `ConfigSwitch` facts): TLS verification off
  (`rejectUnauthorized: false`, `NODE_TLS_REJECT_UNAUTHORIZED`, `verify=False`, `danger_accept_invalid_certs`),
  weak TLS versions, permissive CORS (`origin: "*"` with credentials, reflected origin), cookie flags
  (`httpOnly`, `secure`, `sameSite`), missing CSRF protection on cookie-authenticated writes, security headers.
  Verdict is the switch's value by `traceValue`: unsafe literal, safe literal, or decided by config (unknown).
- **Secrets** (`secrets-1`): hardcoded credentials as a *shape plus a sink* (a literal that flows into a library's
  credential argument: `new Client({ password: "…" })`, `jwt.sign(payload, "literal")`), not entropy guessing;
  secrets that flow into logs or responses (taint with `secret` sources: env reads, secret-manager calls).
  Values are never copied into output.
- **JWT pitfalls** (from `CryptoOp` and `ConfigSwitch` facts of the JWT libraries): verification without an
  `algorithms` allow-list, `none` accepted, `decode` used where `verify` is needed (a decoded claim reaching an
  authorization decision), symmetric secret from a literal, missing `exp`/`aud`/`iss` checks where the library
  makes them opt-in.

## Phase 4: data exposure

- **PII → logs and analytics** (`data-exposure-1`): sources are fields a model marks personal (framework request
  fields such as email and password form fields; ORM columns by declared name or a `--param pii=` list; auth
  library user objects); sinks are the `log` and `analytics` pools and error responses. Sanitizers are redaction
  helpers the logging libraries document.
- **Sensitive data to third parties**: the same flows into `http-client` sinks whose host is a literal outside
  the repository's own domains.
- Needs the Python frameworks to matter for most back ends: **Flask, Django, FastAPI models** with `security()`
  pieces, and the PyPI tier-1 lists for `sql`, `command`, `path`, `http-client`, `auth`.

## Phase 5: Python and Rust parity

- Python: resolver over `symbols("python")` and `types("python")`; PyPI tier 1 for every phase-1 to phase-4 pool;
  python-tuf from the battle test becomes a development-set target for the crypto inventory.
- Rust: `axum` pieces, crates.io tier 1 for `sql`, `command`, `path`, `http-client`, `auth`; the crypto inventory's
  receiver types through `types("rust")` by default when a toolchain is found (opt-in today).

## Phase 6: dependency advisories and security migrations

- **Dependency advisories** (`dependency-advisories-1`): reachable use of a vulnerable API, not just a version
  match. Only with an offline, approved data source (an OSV export checked into a data package, or a path passed
  as a param). No network at run time. Blocked on choosing the source.
- **Security migrations**, built from the same library models (a read piece on the old library, a write piece on
  the new one, a workflow that commits):
  - `jsonwebtoken` → `jose` (and pinning `algorithms` on the way);
  - `node-forge` / `crypto-js` → Web Crypto or `node:crypto`;
  - `request` / `node-fetch` → `fetch` / `undici`;
  - string-built SQL → the driver's parameter binding, where the taint path is local and simple;
  - classical → hybrid or post-quantum algorithms where a library offers them (`@noble/post-quantum`, ML-KEM in
    TLS configuration), driven by the crypto inventory's findings. This is the PQC audit's write side.
- **Guard insertion**: add the project's own guard to an unguarded route, when auth reach found the project's
  guard and one obvious place for it. Always a proposal for review.

## Cross-cutting, any phase

- A **review overlay** format shared by all audits (the PQC one generalized): a human marks a finding confirmed,
  accepted or false, keyed by rule and stable location, and the next run carries it.
- **SARIF** from every audit, so code-scanning UIs can show them.
- **Baseline mode**: report only what is new against a stored output.
- Engine asks collected while building: see each package's `GAPS.md`.
