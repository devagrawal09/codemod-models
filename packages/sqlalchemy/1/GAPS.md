# jssg gaps the model ran into

What the SQLAlchemy 1.x model works around, or can't do, with today's public
jssg APIs, for Python. Each says what the model does instead.

## Dependencies

- **`codemod/deps` reads only `package.json`.** `dependencies()` doesn't read
  `pyproject.toml`, `requirements*.txt`, `setup.py`, `setup.cfg` or `Pipfile`,
  and `dependencyGraph()` reads `uv.lock`, `poetry.lock` and `Pipfile.lock` as
  a step task, not inside a callback. The model reads the manifests and
  lockfiles itself with `codemod/files` and regular expressions. A Python
  `dependencies()` would let every Python model drop its own parser.

## Lookups

- **`symbols("python").definition` stops at installed packages.** A name
  imported from `sqlalchemy` has no definition (the package isn't in the
  workspace), so the model reads the import statements itself to know that
  `Column` is `sqlalchemy.Column`, and follows workspace re-exports with
  `definition` up to four hops.
- **No value tracking.** `holdsOf` follows an assignment back to the call that
  made it within what `definition` gives; a value passed through a function's
  return (`def get_db(): yield SessionLocal()`) or a dependency-injection
  framework is known only from an annotation. FastAPI's `db: Session =
  Depends(get_db)` works because of the annotation.
- **`types("python").typeOf` isn't used.** Its answer for a SQLAlchemy value
  depends on the package being installed where the codemod runs, which a
  codemod can't count on. The model reads annotations and call shapes instead.

## Edits

- **No TOML grammar.** A requirement in `pyproject.toml` can't be edited as a
  node; a workflow rewrites the file's text (`createFile` over it).

## Where callback rules would help

- `event.listens_for(target, name)`: the decorated function is called with
  the arguments of event `name` on `target`.
- `sessionmaker(...)`: calling the result makes a `Session` with those
  options.
