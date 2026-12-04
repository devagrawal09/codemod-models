# @codemod-models/taint-injection

An audit-only workflow: untrusted request input that reaches a SQL, command, file-path or outbound-URL sink
without a sanitizer. It writes nothing to the target, and uses no network and no AI at run time. It reads code
only: it says nothing about what is deployed.

```sh
codemod workflow run -w workflow.ts --target <repo> --dry-run --no-interactive --format jsonl --param name=<repo>
```

The result is the workflow's output (`run_finished.output`), schema `security-audit/1`
(see `docs/security-models/DESIGN.md`).

| Verdict | Where | Meaning |
| --- | --- | --- |
| `tainted` | `findings` | request input reaches the dangerous argument and no sanitizer for that sink is on the path |
| `needs_review` | `findings` | it reaches the argument, and a check on the value, or a call the analysis cannot see into, is on the way |
| `sanitized` | `cleared` | a sanitizer for that sink is on every path, a library check guards the sink, or (URL) a literal scheme and host come first |
| `unknown` | `unknown` | the value comes from a parameter nothing in the repository calls, or the crawl hit its limit |

Rules: `sql-injection`, `command-injection`, `path-traversal`, `ssrf`.

## What it is built from

Everything it knows about a technology is in that technology's model; the list is the import block of
`workflow.ts`.

- **Concepts**: `taint-1` (the analysis), `security-facts-1` (the vocabulary, the API resolver, the ledger).
- **Frameworks** (where input enters): `express-4`, `express-5`, `hono-4`, `next-16`.
- **Libraries** (sinks and sanitizers): the platform (`node-24`, `ecmascript-2025`, `web-platform-1`), npm `sql`
  tier 1, the top 5 of `command`, `path` and `http-client`, and the top 3 of their sanitizer pools, as listed in
  `docs/security-models/LIBRARIES.md`.

## What it does not do

- A library below the cut is not modeled. An import of one is listed in `coverage.models.notModeled` and none of
  its calls is a sink.
- Python, Go, Rust and other languages are counted in `coverage.languages.notCovered`.
- It does not use types. A receiver the dataflow cannot follow and that has no declared type is not resolved.
- A custom sanitizer of the repository is not recognized: the flow is reported, with the function on the path.
- Argument injection into an argv array (no shell) is not reported.
