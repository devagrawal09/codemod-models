# @codemod-models/auth-reach-audit

An audit-only workflow: HTTP routes, server actions and pages that reach a sensitive action with no guard before
it. It writes nothing to the target, and uses no network and no AI at run time. It reads code only. Whether an
unguarded route is acceptable (a login or a public webhook) is a human decision.

```sh
codemod workflow run -w workflow.ts --target <repo> --dry-run --no-interactive --format jsonl --param name=<repo>
```

The result is the workflow's output (`run_finished.output`), schema `security-audit/1`, plus `routes` (counts by
verdict) and `noAction` (routes that reach no sensitive action).

| Verdict | Where | Meaning |
| --- | --- | --- |
| `unguarded` | `findings` | the entry point reaches a sensitive action, and nothing before it or in it is a guard |
| `needs_review` | `findings` | no known guard, and something no model classifies runs before the handler |
| `guarded` | `cleared` | a library guard runs first, or a function before the handler (or the handler itself) reads a credential and can reject |
| `unknown` | `unknown` | the handler's function is not in reach |

Sensitive actions: database writes and deletes (raw SQL counts by its first keyword), processes, file writes and
deletes, payments, emails, admin calls. `--param reads=true` adds database reads.

## What it is built from

The list is the import block of `workflow.ts`.

- **Concepts**: `auth-reach-1`, `security-facts-1`.
- **Frameworks** (entry points, what runs before them, the shape of a hand-written guard): `express-4`,
  `express-5`, `hono-4`, `next-16`.
- **Libraries**: guards from npm `auth` tier 1 and the frameworks' own modules; actions from `sql` tier 1, the
  top 5 of `nosql`, `sensitive-action` and `command`, and the platform's file and process calls
  (`docs/security-models/LIBRARIES.md`).

## What it does not do

- A write through a library with no model (an ORM below the cut) is not seen. The import is listed in
  `coverage.models.notModeled`.
- A guard is recognized by a library fact or by its shape (reads a credential, can reject). It is not checked to
  be correct or sufficient, and authorization (may *this* caller do it) is not told apart from authentication.
- Middleware from a library with no model (`cors`, `helmet`, a logger) makes a route `needs_review`, not
  `unguarded`: the audit does not guess what it does.
- Dynamic dispatch ends the call graph; types are not used.
