# jssg gaps hit by the Zod 3 → 4 migration

Each line covers what the migration needed, the workaround, and what jssg would need.

## Editing

- **Inserting before a list's only item.** `insertBefore(arg, "z.string()")` on `z.record(V)`'s only argument adds no comma, so it writes `z.record(z.string()V)`. Workaround: take the Edit `insertBefore` returns and set its `insertedText` to include `, ` by hand. Needed: `insertBefore`/`insertAfter` that add the list separator whatever the list's length.
- **Edits that aren't from `codemod/ast-edit`.** A plain `{ startPos, endPos, insertedText }` passed to `commitChanges` throws "edit has no file". Workaround: start from an Edit `ast-edit` returned for a node in the same file and change its positions. Needed: a documented way to build a positioned edit for a file (or `commitChanges` taking the file from the node's root).
- **Type nodes in `code` templates.** Filling a hole with a type node in an expression template throws ("takes expression ... not nested_type_identifier"), so `ZodType<O, Def, I>` → `ZodType<O, I>` can't be written as a template. Workaround: `remove(defArgument)`, which removes the list item and its comma. Needed: `code` holes that take type nodes in type positions (a `type` template tag, or holes checked against where they land).

## Reading

- **`typeOf` for ZodError.** Whether `e.errors` is a ZodError's member comes from the Zod 3 model's flow rules (safeParse results, `instanceof`, parameter annotations), not types: a ZodError passed through an untyped helper is missed. Needed: `typeOf` that resolves to Zod's declared types from `node_modules` cheaply enough to call per member access.
- **`codemod/deps` is workflow-only.** The helpers import the Zod 3 and Zod 4 models, which import `codemod/deps`, so they load only in a workflow step, not a plain `jssg run` transform, even with `checkVersion: false`. Needed: `codemod/deps` loadable in transforms (throwing only when called), or lazy module loading.
- **Callbacks are separate isolates.** `zod()` from either model has to be called inside each `forEachFile` callback; a model built in `main()` isn't reachable there. Needed: nothing urgent, but a note in the `forEachFile` docs saves the first surprise.

## Workflows

- **A file's owning package.** The workflow must leave files of a nested package on Zod 4 alone, so it walks `dependencies().packages({ all: true })` for the nearest package.json that declares zod. Needed: `dependencies().ownerOf(path, name)` (or `file.package`) in `codemod/deps`.
