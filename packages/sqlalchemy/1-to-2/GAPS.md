# What the migration leaves, and the jssg gaps behind it

The workflow returns `leftForYou`: one message per place it couldn't rewrite,
naming the file, line and why. The rest of that file is still rewritten.

## Left for you

- **An engine execution whose result outlives the statement**
  (`result = engine.execute(q)`, `return engine.execute(q)`). 2.0 runs it on a
  connection, and the result has to be read before the connection closes, so
  where the `with engine.begin()` block ends is a choice about the code around it.
- **Bound execution** (`table.select().execute()`, `stmt.scalar()`): 2.0 has no
  bound metadata to run it on.
- **`autoload=True` when the metadata's engine isn't a name in the same file.**
- **Session SQL with driver-style parameters** (`%s`, `?`). A session only
  takes `text()` with `:name` parameters, so the SQL itself changes.
- **Sessions with `autocommit=True`, `future=False`, and
  `begin(subtransactions=True)`**: 2.0 has none of these modes, and what
  replaces them depends on where the transaction should start and end.
- **Query methods 2.0 removed**: `from_self()`, `select_entity_from()`,
  `values()`, `value()`, `with_polymorphic()` on a query.
- **With `select=true`: a query on a class held in a variable**
  (`session.query(cls)`), since `scalars()` (objects) or `execute()` (rows)
  depends on whether it is a class or a column. Queries the 2.x model doesn't
  see (a session from a base class in another file) stay `session.query()`,
  which 2.0 still runs.
- **With `typed=true`: columns of a custom type** (`Column(GUID)`), unless
  `types` names their Python type.
- **A string loader path or `join("name")` whose class can't be found** (the
  query's entity isn't a mapped class the workflow can read).
- **The lockfile.** The workflow moves the requirement in `pyproject.toml`,
  `setup.py`, `setup.cfg`, `Pipfile` and `requirements*.txt`; `poetry lock`,
  `uv lock` and the like are yours to run. Companion packages that cap
  SQLAlchemy (Flask-SQLAlchemy 2.x, Alembic before 1.9, sqlalchemy-stubs...)
  get a message to check their version.

## Rewritten, with a catch

- **A `with engine.connect()` block that writes and never commits becomes
  `with engine.begin()`.** 1.x committed each INSERT, UPDATE, DELETE and DDL on
  its own ("autocommit"); 2.0 rolls them back when the block ends. `begin()`
  commits once at the end instead of after each statement, so a failure halfway
  now rolls back the earlier writes too. Only when every engine is 1.x-style:
  with a mix of `future=True` engines nothing changes and you get a message.
- **Each engine execution gets its own `with engine.begin()` block**, so two
  writes in a row stay two transactions, as they were under 1.x autocommit.
  Merging them into one is often what you want, and is yours to do.
- **A dotted string loader path (`joinedload("orders.items")`) becomes
  `defaultload(User.orders).joinedload(Order.items)`**, the way 1.x read it:
  only the last link loads with the named strategy.
- **An annotated relationship (`items: list[Item] = relationship(...)`) gets
  `Mapped[list[Item]]`.** 1.x ignored the annotation; 2.0 reads it, so a hint
  that disagrees with the relationship (a list on a many-to-one) now raises.
- **`select()` makes a join on one class unique** (`.unique()`), as `Query`
  did, so a joined query still gives each object once.
- **Typing the declarative classes (`Mapped[...]`, `mapped_column`) and
  `select()` for queries are opt-in** (`--param typed=true`,
  `--param select=true`). Both are 2.0 style, not 2.0 requirements: code that
  passes the default steps already runs on 2.0.

## jssg gaps

- **`codemod/deps` reads npm manifests only.** Which SQLAlchemy a Python file is
  on comes from reading `pyproject.toml`, `setup.py`, `setup.cfg`, `Pipfile` and
  `requirements*.txt` as text, and the bump rewrites that text with
  `file.write(..., { check: false })`: there is no TOML or requirements grammar.
- **Definitions stop at installed packages**, and there is no value tracking,
  so "this name holds a session" is worked out by following assignments,
  `with ... as` targets, annotations and `self.x` in the same file.
- **`ensureImport`**: a second ask for the same name gives an alias
  (`text2`); it adds a new `from sqlalchemy import text` line instead of
  joining an existing `from sqlalchemy import ...`; the order of new import
  lines isn't the same from run to run; and attribute names (`x.text`) count
  as taken.
- **`insertAfter` of a keyword argument inserts a statement**, and a
  `keyword_argument` place refuses template text, so adding `bind=engine` to a
  call rebuilds the whole call.
- **Workflow checks keep helpers out of `workflow.ts`.** The body may not use a
  module that imports `codemod/ast-edit`, and `files` only works inside a step,
  so the manifest globs are copied into the workflow and each step calls one
  helper.
- **`forEachFile` callbacks can't share state** (each runs on its own), so
  reading which engines are 2.0-style is its own step, and the mapped classes
  for typed relationships are re-read once per run.
- **Step file names may come absolute**, in this package's messages and in the
  models' errors; messages make them relative by trying each suffix against
  `files.exists`.
- **A template hole takes expressions only**: an annotation like `list[Item]`
  is a `generic_type`, so `Mapped[...]` goes around it as text.
- **Edits are immutable and can't be wrapped**: wrapping a statement in a
  `with` block copies the statement's text around a hole for the call, so a
  statement with a multi-line string or a multi-line call is left.
