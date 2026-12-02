# jssg gaps hit by the oRPC 1 → 2 migration

Found while building on codemod engine/2.1 (Dec 2). Each item says what the migration does today.

- **`ensureImport` writes `;` in files without semicolons.** It added `import { openapi } from
  '@orpc/openapi';` to files whose imports have none. `addImport` in `src/syntax.ts` strips it
  when the file's first import has no `;`. jssg's semicolon fix-up should read the file's style.
- **An import that replaces a removed one overlaps it.** Removing `import { EventPublisher } from
  '@orpc/server'` and `ensureImport`ing `MemoryPublisher` puts the new import at the old one's end,
  inside the removed range, and `commitChanges` throws. `migrateImports` replaces the statement
  with the new import's text instead. `ensureImport` could take `{ replacing: statement }`.
- **Edits at a byte offset need a node.** An edit built as `{ startPos, endPos, insertedText }`
  has no file, and `ensureImport`'s edit is read-only. `replaceRange` makes `node.replace()` and
  overwrites its range and text. An `insertAt(node, index, text)` / `replaceRange` in
  `codemod/ast-edit` would replace that.
- **No "a property and its comma".** Removing the only property of `{ status: 503 }` leaves
  `{  }`; the migration removes the whole argument then. `remove()` on the last pair could take
  the braces' padding, or ast-edit could offer `removeProperty`.
- **Statuses take a pass of their own.** oRPC 2 maps codes to statuses per handler, while
  oRPC 1 set them where errors were thrown, so every file is read (`readErrorStatuses`) before
  any is written. `forEachFile` callbacks can't share what they read, so that is a separate
  `forEachFile` step whose outputs feed the next one's callback as a frozen copy. Fine, but a
  cross-file "collect then write" step shape would save reading each file twice.
- **A function step that commits isn't "runnable" to `workflow validate`.** The first workflow
  ran `step("...", () => { ...commitChanges(...) })` and validation refused the package
  ("does not define runnable behavior"): only `forEachFile`, `shell`, `astGrep`, `codemod`,
  `agent` and `shard` count. The workflow now uses `forEachFile`; `migrateProject` stays for
  composing in a function step. `inspection.calls("commitChanges")` should count too.

## Callback rules and entry-point parameters

Places where declared callback rules or return-value models (the caller-walk proposal) would
make the migration exact:

- **Middleware called through helpers.** `output` passed to a helper (`helper(output)`) is
  reported; a rule "argument 2 of a middleware is called with `{ output }` in oRPC 2" plus a
  caller walk into `helper` would rewrite the call there.
- **`.use(m, mapInput)` with an inline middleware.** Rewriting needs `os.middleware(m)` with the
  right base context; knowing which builder's context flows into argument 0 would allow it.
- **Statuses passed in variables.** `new ORPCError(code, { status })` with `status` from a
  parameter is reported; a caller walk would give the values each call site passes.
- **Exclude/filter callbacks.** `exclude: isInternal` becomes `filter: (contract, path) =>
  !(isInternal)(contract, path)`; oRPC 1 called it with `(procedure, path)`. A rule describing
  what each argument is in both majors would let the migration rewrite the body.
- **Link URLs from config.** `url: env.RPC_URL` is reported; an entry-point parameter value for
  `env.RPC_URL` would let it split origin and path.

## Not verified at runtime

The rewrites follow oRPC 2.0.0-beta.54's published types and source, not a running app:
`.meta(openapi.prefix(p))` on a router builder (oRPC 2's `.router()` applies builder meta to each
procedure), the merged order of `openapi.prefix` and a procedure's own path, and `filter`'s
`(contract, path)` arguments.
