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
