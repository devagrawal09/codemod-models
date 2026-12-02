# jssg gaps the model ran into

What the SQLAlchemy 2.x model works around, or can't do, with today's public
jssg APIs, for Python. Each says what the model does instead.

## Dependencies

- **`codemod/deps` reads only `package.json`.** `dependencies()` doesn't read
  `pyproject.toml`, `requirements*.txt`, `setup.py`, `setup.cfg` or `Pipfile`,
  and `dependencyGraph()` reads Python lockfiles only as a step task, not
  inside a callback. The model reads manifests and lockfiles itself with
  `codemod/files`.

## Lookups

- **`symbols("python").definition` stops at installed packages.** A name
  imported from `sqlalchemy` has no definition, so the model reads import
  statements itself and follows workspace re-exports with `definition`.
- **No value tracking.** `holdsOf` knows a session from an annotation or the
  call that made it; a session handed out by a generator (`def get_db(): yield
  SessionLocal()`) is known only where it is annotated.

## Edits

- **`ensureImport` asked twice for the same name gives an alias.** In one
  file, a second `ensureImport(root, { from: "sqlalchemy.orm", name: "Mapped" })`
  before commit adds `Mapped as Mapped2`, and later imports from a module grow
  the first call's edit in place. The model asks once per file and name and
  reuses the answer, so a file's edits must be committed together.
- **`ensureImport` counts attribute names as taken.** A file that calls
  `query.delete()` gets `from sqlalchemy import delete as delete2`. The code
  is right, the name is not what a person would write. Edit objects can't be
  rewritten or wrapped (`insertedText` has no setter, and a copy loses its
  file), so the model can't undo the alias.
- **`ensureImport` adds a statement instead of joining an existing one.** With
  `from sqlalchemy.orm import relationship` in the file, asking for `Mapped`
  adds `from sqlalchemy.orm import Mapped` on a new line.
- **`insertAfter` on a name inserts a statement.** An annotation can't be
  added after an assignment's target; the model replaces the assignment with a
  `$NAME: T = $VALUE` template, which keeps edits made inside the value.
