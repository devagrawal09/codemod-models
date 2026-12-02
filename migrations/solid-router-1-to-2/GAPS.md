# jssg gaps the Solid Router 1 to 2 migration ran into

Things the migration works around, or can't do, with today's public jssg
APIs. Each says what it does instead.

## Edits

- **`ensureImport` doesn't see names the same commit removes.** Turning
  `<Router>` into `const Router = createRouter(...)` wants the name `Router`,
  which the import being removed still holds, so `freshName` gives `Router2`.
  The migration builds one import plan per file and frees dropped names itself.
- **Removing an import overlaps an insertion after it.** `remove(importStatement)`
  covers the line end, and `ensureImport` inserts there, so `commitChanges`
  throws "edits overlap" (still true on engine/2.1 for `createMemo` from
  `solid-js` when the `@solidjs/router` import goes away). The migration writes
  new import statements in place of the removed one instead of calling
  `ensureImport`.
- **`code` templates aren't indented to where they land.** A two-line
  template replacing an arrow body comes out unindented; the migration writes
  the indentation into the template, which is only right at one depth.
- **Moving code to module scope needs a scope check.** There's no "is this
  name visible at the top of the file" query, so the migration walks each
  identifier's definition to see if it sits inside a function.

## Versions

- **No manifest edit in the workflow.** The workflow migrates source only;
  bumping `@solidjs/router` (and `solid-js`) to 2.x is left to the person or
  a `codemod/deps` step, because the 1.x model checks the manifest still
  declares 1.x while the migration reads.
