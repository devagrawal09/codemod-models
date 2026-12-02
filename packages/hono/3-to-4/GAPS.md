# jssg gaps the migration ran into

Gaps in reading Hono code are in the models' GAPS.md ([3](../3/GAPS.md),
[4](../4/GAPS.md)).

## Edits

- **`ensureImport` and `freshName` count property names as taken.** A file
  with `c.stream(...)` gets `import { stream as stream2 }`, because
  `property_identifier` nodes are counted with bindings. The migration plans
  its own imports (`src/util.ts`), counting only binding identifiers. jssg
  would need to skip member and property names.
- **`ensureImport` twice for one pending name adds a second local.** Two
  rewrites in a file that both need `getCookie`, before either is committed,
  get `getCookie` and `getCookie as getCookie2`. The migration keeps one plan
  per file and reuses a name it already added.
- **The same edit twice in one commit is an overlap.** Helpers that share a
  file's import edit return the same `Edit` object, and `commitChanges()`
  rejects it as overlapping itself. `unique()` drops repeats; jssg could treat
  an identical object (or identical range and text) as one edit.
- **`insertBefore` on an argument adds no comma.** Writing a path in front of
  `use(mw)`'s handlers replaces the whole call with a template and a list
  hole instead.
- **A `property_identifier` can't be replaced with `code("json")`.** The
  replacement parses as an identifier and the kinds don't match. The migration
  replaces the whole member (`$OBJECT.json`); a type name goes through
  `builders(lang).type_identifier(text)`.
- **`node.getRoot()` returns a new object on each call.** Caches keyed by the
  root in a `WeakMap` never hit, so the import plan is keyed by
  `program.key()`.

## Reads

- **A context or app the model can't tie to a handler or `new Hono()`.**
  `ctx.jsonT()` on a parameter with no type, in a function registered nowhere
  the model sees, isn't rewritten; `findUpgradeProblems` lists it by name
  instead. The caller walk (proposal on the 2.1 thread) would tie it to the
  handler that passes `c` on.
- **`OpenAPIHono` from `@hono/zod-openapi`** is a subclass the Hono models
  don't recognize, so routes on it keep their 3 code. An `@hono/zod-openapi`
  model would cover it.
