# @codemod-models/sqlalchemy-1

A SQLAlchemy 1.x model for jssg codemods, written against 1.4 (the line every
1.x project upgrades through). It reads declarative classes with their columns
and relationships, Core tables and statements, engines and sessions, legacy
`session.query()` chains, `execute()` calls, loader options and events. It
knows SQLAlchemy 1.x and nothing else, and uses only public jssg APIs.

```ts
import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { sqlalchemy } from "@codemod-models/sqlalchemy-1";

export default async function workflow() {
  await step(forEachFile({ include: ["**/*.py"] }, (file) => {
    const root = parse(file).root();
    const { findQueries } = sqlalchemy();
    // Queries that load a whole table into memory.
    for (const q of findQueries(root)) {
      if (q.terminal === "all" && !q.chain.some((c) => c.method === "filter" || c.method === "limit")) console.log(q.node.text());
    }
  }));
}
```

## API

| Helper | Reads |
| --- | --- |
| `findModels(node)` | Declarative classes: `kind` is `base`, `mapped`, `abstract` or `mixin`; `tableName`, `tableArgsNode`, `registryMapped` |
| `modelOf(name)` | The class a name refers to, in any workspace file |
| `isDeclarativeBase(node)`, `findBaseFactories(node)` | `declarative_base()`, `registry().generate_base()`, `@as_declarative` |
| `columnsOf(model)` | `Column(...)` attributes: `key`, `dbName`, `typeName`, `primaryKey`, `nullable`, `unique`, `index`, `foreignKey`, `wrapper` (`deferred`, `column_property`, `declared_attr`), `annotationNode` |
| `relationshipsOf(model)`, `targetOf(rel)` | `relationship(...)`: `target`, `backPopulates`, `backref`, `lazy`, `uselist`, `cascade`, `secondaryNode` |
| `findTables(node)`, `findMetadata(node)` | `Table(...)` with columns, `autoload`, `schema`; `MetaData(...)` with `bind` |
| `findStatements(node)` | `select`, `insert`, `update`, `delete`, `text`, `exists`, `union`; `form` is `function`, `list` (`select([...])`) or `method` (`users.select()`) |
| `findCases(node)` | `case(...)` in the list, positional or dict form |
| `findEngines(node)`, `findSessionFactories(node)` | `create_engine` and kin (with `future`), `sessionmaker`, `scoped_session`, `Session(...)` (with `bind`, `autocommit`) |
| `holdsOf(expr)` | What an expression holds: `engine`, `connection`, `session`, `sessionFactory`, `query`, `result`, `row`, `inspector` |
| `findQueries(node)` | `session.query(...)` chains: `entityNodes`, `chain`, `terminal` |
| `findExecutions(node)` | `execute()` on engines, connections, sessions and bound statements: `statement` kind, `params` (`dict`, `list`, `multiple`, `kwargs`) |
| `findLoaderOptions(node)` | `joinedload(...)` and kin, with `stringPaths` for `"a.b"` paths |
| `findEvents(node)` | `event.listen(...)`, `@event.listens_for(...)` |
| `findApiCalls`, `apiOf`, `isApi` | Any SQLAlchemy name, through `import sqlalchemy as sa`, aliases, wildcards and workspace re-exports |
| `addColumn`, `addRelationship`, `removeColumn`, `setTableName` | Edits on a class (each throws when unsafe) |

## How it recognizes SQLAlchemy

Only through imports: `from sqlalchemy... import x`, `import sqlalchemy as sa`
(`sa.orm.relationship`), wildcards, and names a workspace module re-exports.
A class is a model when it inherits from a declarative base (through any
number of workspace classes and files), is decorated with `@as_declarative`
or `@registry.mapped`, or is a mixin whose body declares columns.

`holdsOf` answers from what the code shows: annotations (`db: Session`,
`Optional[Session]`), the calls a value comes from (`SessionLocal()`,
`engine.connect()`, `session.query(...).filter(...)`), `with ... as`, and
`self.x` assigned in the class.

## Version check

Each helper first checks that the nearest `pyproject.toml` (PEP 621 or
Poetry), `setup.cfg`, `setup.py`, `Pipfile` or `requirements*.txt` that
declares SQLAlchemy puts the file on 1.x: the version a `uv.lock`,
`poetry.lock` or `Pipfile.lock` beside it installs while the range still
accepts it, else the range's minimum. Otherwise it throws, naming the file
and the range. `sqlalchemy({ checkVersion: false })` skips the check.

## Before and after

```python
# before
users = session.query(User).filter(User.active == True).all()
```

```ts
for (const q of findQueries(root)) q.entityNodes.map((e) => e.text()); // ["User"]
// q.chain: filter, all; q.terminal: "all"
```

See [GAPS.md](GAPS.md) for what today's jssg APIs make the model work around.
