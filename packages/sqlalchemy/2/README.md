# @codemod-models/sqlalchemy-2

A SQLAlchemy 2.x model for jssg codemods. It reads declarative classes
(`DeclarativeBase`, `Mapped[...]`, `mapped_column`), relationships, Core
tables and statements, engines and sessions, legacy `session.query()` chains,
`execute()` calls, loader options and events, and edits mappings to their
typed form and queries to `select()`. It knows SQLAlchemy 2.x and nothing
else, and uses only public jssg APIs.

```ts
import { parse } from "codemod/ast-grep";
import { forEachFile, step, commitChanges } from "codemod/workflow";
import { sqlalchemy } from "@codemod-models/sqlalchemy-2";

export default async function workflow() {
  await step(forEachFile({ include: ["**/*.py"] }, (file) => {
    const root = parse(file).root();
    const m = sqlalchemy();
    // Move legacy session.query() calls to select(), where the rows stay the same.
    const edits = [];
    for (const q of m.findQueries(root)) {
      try { edits.push(...m.queryToSelect(q)); } catch (e) { console.log(String(e)); }
    }
    commitChanges(edits);
  }));
}
```

## API

| Helper | Reads |
| --- | --- |
| `findModels(node)` | Declarative classes: `kind` is `base` (`class Base(DeclarativeBase)`), `mapped`, `abstract` or `mixin` |
| `modelOf(name)`, `isDeclarativeBase(node)`, `findBaseFactories(node)` | The class a name refers to; bases |
| `columnsOf(model)` | `mapped_column(...)`, `Column(...)` and `name: Mapped[T]` alone: `api`, `mappedTypeNode`, `optional`, `typeName`, `primaryKey`, `nullable`, `foreignKey`, `wrapper` |
| `relationshipsOf(model)`, `targetOf(rel)` | `relationship(...)`: `target` from the call or `Mapped[List["Address"]]`, `mapped` (`Mapped`, `WriteOnlyMapped`, `DynamicMapped`), `collection`, `backPopulates`, `lazy` |
| `mappedOf(annotation)` | `Mapped[T]` and kin: `T`, optional, collection |
| `findTables`, `findMetadata`, `findStatements`, `findCases` | Core: `Table(...)` with `autoload_with`; `select`, `insert`, `update`, `delete`, `text`; `case(...)` |
| `findEngines`, `findSessionFactories`, `holdsOf` | `create_engine`, `create_async_engine`; `sessionmaker`, `async_sessionmaker`, `scoped_session`; what an expression holds |
| `findQueries(node)` | Legacy `session.query(...)` chains: `entityNodes`, `chain`, `terminal` |
| `findExecutions(node)` | `execute`, `scalars`, `scalar`, `exec_driver_sql` on connections and sessions, with `params` (`dict` or `list`) |
| `findLoaderOptions`, `findEvents` | `joinedload(...)` and kin; `event.listen`, `@event.listens_for` |

| Edit | Does |
| --- | --- |
| `toMappedColumn(column, options?)` | `email = Column(String(120), nullable=False)` → `email: Mapped[str] = mapped_column(String(120), nullable=False)`; optional unless a primary key or `nullable=False`; `options.optional: "union"` writes `str \| None`; `options.typeFor` names types `PYTHON_TYPES` doesn't |
| `toMappedRelationship(model, rel, modelsByName)` | `addresses = relationship("Address")` → `addresses: Mapped[List["Address"]] = ...`; many-to-one (a foreign key to the target) → `Mapped[Optional["User"]]`; `lazy="dynamic"` → `DynamicMapped` |
| `queryToSelect(query)` | `session.query(User).filter(x).all()` → `session.scalars(select(User).where(x)).all()`, with the same rows for each method (see below) |
| `addColumn`, `addRelationship`, `removeColumn`, `setTableName` | Class edits (each throws when unsafe) |

`queryToSelect` keeps what each `Query` method returned:

| `Query` | `select()` |
| --- | --- |
| `.all()`, `.one()`, `.one_or_none()` on one class | `session.scalars(select(User)...).all()` |
| the same on columns | `session.execute(select(User.id, User.name)...).all()` (rows, as before) |
| `.first()` | `.limit(1)` and `.first()` |
| `.scalar()` | `session.execute(...).scalar_one_or_none()` (still raises on several rows) |
| `.count()` | `session.scalar(select(func.count()).select_from(select(...).subquery()))` |
| `.get(id)` | `session.get(User, id)` |
| `.delete()`, `.update(values)` | `session.execute(delete(User).where(...)).rowcount` |
| `.yield_per(n)`, `.populate_existing()` | `.execution_options(...)` |
| `joinedload(...)` in `.options()`, or `.join()` on one class | `.unique()` before the method, as `Query` gave each object once |

It throws for a query kept in a variable or iterated (no method runs it
there), for one entity that may be a class or a column (`session.query(cls)`:
`scalars()` or `execute()` depends on which), and for a method `select()` has no form of (`.with_parent()`,
`.params()`).

## Version check

Each helper first checks that the nearest `pyproject.toml` (PEP 621 or
Poetry), `setup.cfg`, `setup.py`, `Pipfile` or `requirements*.txt` that
declares SQLAlchemy puts the file on 2.x: the version a `uv.lock`,
`poetry.lock` or `Pipfile.lock` beside it installs while the range still
accepts it, else the range's minimum. Otherwise it throws, naming the file
and the range. `sqlalchemy({ checkVersion: false })` skips the check.

See [GAPS.md](GAPS.md) for what today's jssg APIs make the model work around.
