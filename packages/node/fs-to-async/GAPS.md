# Engine gaps fs-to-async ran into (codemod engine/2.1 @ 78bdb91)

## Edits

- **No `async` placement helper.** Nothing puts `async` after decorators and
  `public` / `static` / `override`. The workflow replaces the `function`
  keyword, an arrow's first token, or a plain method's name with `async …`,
  and reports decorated or modified methods as `cant-edit-modifiers`.
- **`ensureImport` and removing the import it sits next to overlap.**
  Dropping `import { readFileSync } from "node:fs"` while `ensureImport` adds
  `node:fs/promises` gives two edits at the same spot, and `commitChanges`
  refuses them. When the whole sync statement goes, the workflow replaces it
  with the new import (names from `freshName`) instead of calling
  `ensureImport`.
- **No formatting.** `languageServer(lang).format` isn't in this API; the
  workflow doesn't format.
- **One commit per language, not per file.** Per-file commits can leave a
  callee async and its caller unedited when one file fails. The workflow
  commits a language's edits together; a failure is one `edit-failed` line
  and nothing written for that language.

## Reads

- **No control-flow or edge filters.** A function with one bad caller stays
  sync even when the bad path is rare. `Promise.all(arr.map(f))` is a
  `callback` edge, not special-cased.
- **Unresolved calls.** `callGraph` has resolved calls only. Instead of
  diffing every call against `callees`, the workflow blocks a function whose
  name is used anywhere other than a resolved call, an import or an export
  (`unresolved-call`). That is stricter (jiti's `Error.captureStackTrace(err,
  jitiRequire)` blocks `jitiRequire`) but never misses a value use the
  symbols index sees.
- **One graph per language.** A TS function imported from a `.tsx` or `.js`
  file is `other-language` (found by resolving the other files' relative
  specifiers with `symbols(lang).resolveModule`).
- **`types(lang)` is called in each step** so `via: "type"` edges exist when
  the TypeScript 7 checker is there; when it isn't, the walk uses value
  resolution only.
- **`require("fs").readFileSync` is matched by syntax**, as the resolver
  doesn't follow members of a call result.
- **`dataflow` plays a small part.** It classifies a call's value as already
  consumed (`Promise.*`, `.then`) and names the `via` of a `would-float`. The
  `await` on the call itself is what keeps stores and property reads right,
  so no later use needs following.
