# pqc-audit

An audit-only public-key inventory of one repository, for a post-quantum migration. Detection and reporting only: no
network, no AI, nothing written to the target, no key material read.

```sh
codemod workflow run -w workflow.ts --target <repo> --dry-run --no-interactive --format jsonl \
  --param name=<repo name> --param unit=repo/<name> \
  [--param include='["src/**"]'] [--param ts='[...]'] [--param tsx='[...]'] [--param js='[...]'] [--param rust='[...]'] \
  [--param walk='["."]'] [--param formats=true]
```

The output (`run_finished.output` in `--format jsonl`) is the `pqc-audit/2` schema: the candidate inventory, the
observations (`uses`, `rustUses`, `commands`, `rustImports`, `lookalikes`, `markers`), signature headers, and the
coverage, including `coverage.models` (models used, imports of libraries no model covers, calls into a modeled library
that no fact covers). `--param formats=true` adds `formats`: upstream-schema findings, a coverage ledger, a CycloneDX 1.6
CBOM and a Markdown report, all made by `crypto-inventory-1`.

## How it is built

| Piece | What it does here |
| --- | --- |
| `scan-crypto-1` (tool) | Upstream candidate scanner: places to read, file and line only. Secret and key files are excluded by glob and never opened. |
| `crypto-cli-1` (tool) | Command lines of crypto tools in build scripts and CI (text match on one line, labeled). |
| library models (`node-24`, `web-platform-1`, `jose-6`, `jsonwebtoken-9`, `node-forge-1`, KMS SDKs, ...) | Each library's `crypto` facts: how each API fixes its algorithm. |
| crate models (`rustls-0.23`, `ring-0.17`, `aws-lc-rs-1`, ...) | Each crate's `rust` facts: what a call into it fixes. |
| `security-facts-1` (concept) | Resolves which calls reach a modeled library. |
| `crypto-inventory-1` (concept) | Classifies each call from its facts, assembles the output, writes the formats. |

Library coverage is fixed by `docs/security-models/LIBRARIES.md`: npm `crypto` tier 1 and tier 2, npm `kms`, crates.io
`crypto` tier 1 and tier 2 (rule 11: Dev raised the crypto tiers for 2.1), and the platform built-ins. The tier-2 tables
there say which tier-2 libraries have a model yet. Python and the other languages the candidate scan reads are reported as not covered,
with their candidate counts.

## Policy

1. **An exact public-key algorithm identifier sent to a key-management service is a `needs_validation` finding.** The
   key lives in the KMS, but the code chose a quantum-vulnerable algorithm. Only an exact identifier counts (each KMS
   SDK model's own table), and a literal or dataflow must show it reaching the KMS call. A dynamic value, or a value that
   is not an exact identifier, stays a **marker** with the reason. It never becomes `confirmable`: key size and rotation
   are KMS metadata, not code. KMS calls made over raw HTTP (no SDK) are not modeled.
2. **TLS that code only inherits stays a marker.** A default HTTPS client and similar settings are listed, not reported:
   the code does not choose the key exchange or certificate algorithms, the peer and the platform do. Code that pins or
   relaxes TLS is classified.

What is never silently dropped: a name that looks like crypto and does not resolve is a **lookalike**; a public-key
algorithm identifier outside a classified call is a **marker**; a language without a semantic pass is **not covered**
with its candidate counts; every listed file is scanned or counted as skipped with a reason.

## Attribution

Based on [Factory-AI/migrate-post-quantum](https://github.com/Factory-AI/migrate-post-quantum) at `6f636d23` (MIT, see
`LICENSE.migrate-post-quantum`): its candidate line scanner and `crypto-patterns.json` (unchanged, in `scan-crypto-1`),
its findings and coverage-ledger schemas, and its CBOM export (ported into `crypto-inventory-1`). The pinned upstream
validators check the findings and ledger in this package's tests.
