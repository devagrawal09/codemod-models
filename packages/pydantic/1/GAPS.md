# jssg gaps hit by the Pydantic 1 model

Each line covers what the model needed, the workaround, and what jssg would need.

## Reading

- **No Python manifests in `codemod/deps`.** `dependencies()` reads `uv.lock`, `poetry.lock` and `Pipfile.lock`, but nothing reads which version a project *declares* in `requirements*.txt`, `pyproject.toml`, `setup.py`, `setup.cfg` or `Pipfile`, and most Python apps ship only those. Workaround: `src/requirements.ts` parses them as text with regexes (PEP 508, Poetry tables, Pipfile tables). Needed: Python manifests in `declarations()`/`packageOf()`, like `package.json`.
- **Lockfiles only at the root.** `dependencies().installed()` reads the workspace root's lockfile, so a monorepo's nested `poetry.lock` is invisible. Workaround: fall back to declarations. Needed: the nearest lockfile per file.
- **`typeOf` returns a string.** `u.dict()` with `u: User` gives `"User"` (or `"Type[User]"`), not the class node, so the model re-finds `class User` by name in the file and its imports, three levels deep. Needed: `typeOf` returning the class's definition node, or a `classOf(node)` lookup.
- **No constant evaluator.** Config values, `Field(...)` keywords and validator flags sit behind module constants. Workaround: `staticValue()` in `src/values.ts` over `symbols().definition`. Needed: `evaluate(node)` in `codemod/ast-grep` (same gap as Zod 3).
- **Python has no `symbols().importsOf(file)`.** Recognizing `from pydantic import BaseModel as B`, `import pydantic as pd` and `from pydantic import fields` needs each file's import aliases. Workaround: read `import_from_statement`/`import_statement` nodes and module-level alias assignments once per file (`perFile`). Needed: a per-file import table (local name, module, exported name).
- **One package, two majors.** `pydantic` 2 ships Pydantic 1 as `pydantic.v1`, so the major is per import, not per file (same as `zod/v3`). Workaround: the version check returns the modules that serve Pydantic 1 for the file.
- **`codemod/deps` is workflow-only.** Same as every model: call it inside a step.

## Callback rules

- `@validator(...)`: the function is called with `(cls, value, values, config, field)`; `values` holds the already-validated fields, in declaration order. A rule would let dataflow know `values["x"]` is field `x`.
- `@root_validator`: called with `(cls, values)`, a dict of every field; the return value replaces it.
- `Field(default_factory=fn)`: `fn` is called with no arguments and its result is the field's default.
- `class Config: schema_extra(schema, model)`: called with the generated schema dict and the model class.
