# jssg gaps hit by the Pydantic 2 model

Each line covers what the model needed, the workaround, and what jssg would need. The reading gaps of the Pydantic 1 model (no Python manifests in `codemod/deps`, root-only lockfiles, `typeOf` returning a string, no `evaluate`, no per-file import table) apply here too.

## Editing

- **`code()` of a Python assignment is refused in a statement's place.** Replacing `class Config:` with `code("model_config = ConfigDict(...)")` throws "the place of class_definition takes _compound_statement, ... not assignment"; the template parses as an expression, not an `expression_statement`. Workaround: replace with plain text. Needed: templates that parse as statements where a statement goes.
- **`insertAfter()` on an argument or dict item adds a line, not a list item** (as in JavaScript). Workaround: rewrite the closing bracket token (`)` → `, from_attributes=True)`), which keeps edits inside the list composable. Needed: `insertAfter` adding a list item in Python argument lists, dicts and import lists.
- **`code("(...)")` for an argument list parses as a tuple** and is refused in the `argument_list`'s place. Same workaround.
- **`ensureImport` adds a second `from pydantic import ...` statement** instead of merging into the file's existing one, and its insertion point sits at the end of the last import, so removing that whole statement in the same commit overlaps. Workaround: put a new name in place of an old one from the same module (`validator` → `field_validator`), or the whole new import in place of a removed statement. Needed: `ensureImport` merging into an existing `from m import` and a `retireImport(node, name)` that drops an import when nothing uses it.
- **`ensureImport` keeps state per file across calls.** A second request for a name whose first edit was never committed (`findDeprecated` then `replaceDeprecated` on the same file) gets a fresh name (`field_validator2`), and a later request for the same module returns no edit because it rides on the first request's edit, so dropping that edit drops both. Workaround: `findDeprecated` asks for no imports, and the model places all of a module's requests together. Needed: `ensureImport` with no hidden state, or a way to ask for several names as one edit.
- **`typeOf` doesn't follow `Self` returns without the package installed.** `u = User.model_validate(d)` has no type, so the model follows single assignments itself (`byAssignment`).

## Callback rules

- `@field_validator`: called with `(cls, value, info)`; `info.data` holds the fields validated so far.
- `@model_validator(mode="after")`: called on the instance; `mode="before"` with the raw input.
- `Field(default_factory=fn)`: `fn()` (or `fn(data)` when it takes one argument).
- `TypeAdapter(T).validate_python(x)`: returns a `T`, which would let `typeOf` type the result.
