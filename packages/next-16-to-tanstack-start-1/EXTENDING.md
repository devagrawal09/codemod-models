# Local compatibility choices

The CLI JSON/JSONL result contains the versioned `report`; `--param report=compatibility.json`
also writes an explicit new target-relative JSON sidecar. `--param reportOnly=true` runs the
available static checks without installing or migrating. A refusal keeps its nonzero exit
and no-write behavior; a report can name other issues discovered during that check.

- **App option:** Change and verify the identified shape in a source checkout. If migration
  has already written a result, a local adjustment to that migrated checkout is also possible.
  A new migration made from the original source does not absorb edits to a previous output.
- **Workflow option:** Use a separate checkout or local fork of this workflow repository at
  the revision being extended. Install its workspace dependencies; edit the named planner
  or model and add a minimal positive fixture and a negative control. Run the focused tests
  and validate the fork. From a disposable copy of the original app, select that fork with
  `codemod workflow run -w /path/to/fork/packages/next-16-to-tanstack-start-1 -t /path/to/source`
  with the same app selection. Compare actual paired behavior before removing a refusal.
  An optional minimal upstream reproducer can establish the behavior independently; this
  workflow does not draft, submit, or request one.
- **Parameter option:** A parameter changes only the stated selection or report output. It
  does not weaken protection checks or permit unsupported conversions.

The normal `src/start/migration.json` marker lists the affected paths and finalization
state, not the original source commit. Keep the source revision separately for fresh
generation. A finalized marker makes later invocations report-only with respect to app
code. An unfinalized marker permits only finalization, subject to its recorded path and
package config checks; it can format existing generated code but does not replan edits.
Compare the stock and migrated builds and verify the reported locations; the workflow does
not emit a route inventory or runnable verification script.

## Package a local maintainer handoff

A source-only option belongs to the app; it does not require an upstream
workflow patch. For a generic workflow option, use a local fork, whether it
lives in the app, in a separate checkout, or on a local branch. Start from the
maintainer's current integration revision for this workflow. Record the exact
base commit and tree, and name the patch branch
`fix/next-start/<issue-id>` (one stable report issue per branch when practical).
The fork passed to `-w` must be the same revision being tested and handed off.

1. Reproduce the issue in the smallest **synthetic** fixture. Include an
   adjacent supported case or a similar-looking negative. For a protection,
   compare allowed and denied behavior, middleware/guard order, status and
   redirects as applicable; an unproved variant still refuses before writes.
   Keep the fixture independent of app identities, real credentials, services,
   and the held-out app. Held-out inputs are never read or replayed; only their
   counts and blockers are shared. The report does not generate a fixture.
2. Put the framework fact in its versioned model and the conversion in the
   appropriate step above. Add the fixture and assertions in this package's
   test tree. Cover unchanged app semantics or the deliberately unchanged
   refusal. Do not encode the app name, path or a golden reference patch in a
   generic implementation.
3. Run the new focused test, code/model typechecks, the workflow package tests,
   and Codemod 2.2.1 validation. From the workflow repository:
   `npm run typecheck -w @codemod-models/next-16-to-tanstack-start-1`,
   `npm test -w @codemod-models/next-16-to-tanstack-start-1`, and
   `npx -y codemod@2.2.1 workflow validate -w packages/next-16-to-tanstack-start-1 --disable-analytics`.
   Run paired stock/migrated checks relevant to the changed behavior when
   feasible. Separate source/setup failures and unavailable checks from actual
   failures. A compiled app alone does not prove behavioral parity.
4. Commit on the local branch. Export the patch series with
   `git format-patch --output-directory handoff/patches <base-commit>..HEAD`.
   Include the synthetic fixture and test in the commits, plus a short PR-style
   note, exact commands and results (including failures), and a SHA-256 for
   the handoff archive. Do not push or open a PR.

In the PR-style note, include:

- **Issue and base:** report ID, source shape and exact base commit/tree.
- **Change and scope:** model fact, workflow step, target behavior, and the
  similar shape kept unchanged or refused.
- **Evidence:** before/after on the fixture, paired observations, exact gates
  and exit statuses, and anything not verified.
- **Report/guide feedback:** what you read, where the guidance was unclear,
  and any changed setup assumptions.

Upload the local series and notes for review. The maintainer replies
**APPROVE** or **BOUNCE** with specific findings; a bounced report or guide
gap can be fixed separately. An approved series is integrated locally and the
resulting tree is the base for later work. Nothing is pushed.
