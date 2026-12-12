# @codemod-models/mongoose-8

An independent npm model for Mongoose **8** only. Does not evaluate project code, connect to MongoDB, write files, or import another major. It uses public JSSG `codemod/ast-grep`, `codemod/ast-edit`, and `codemod/semantic`.

## Public API

- `major`: literal version, **8**.
- `inspect(root, options?) → MongooseFacts`: read bindings, schemas/fields, models, indexes, middleware, connections/settings, and model/document query call forms. Pass `{semanticLanguage: "javascript"}` (or the compatible TypeScript/TSX language) in a semantic-workspace context to resolve simple cross-file ESM imports; unresolved references are not silently guessed.
- `named(node)`, `propertyName(node)`, `objectProperty(node, key)`: static AST inspection helpers.
- `editQueryMethod(query, method)` returns a token edit for supported methods.
- `editSchemaStrictQuery(schema, value)` returns an optional edit for a static schema.
- `editReviewBefore(node, message)` returns a review-comment insertion.
- `editDropLastQueryArgument(query)` returns an optional file-bound removal; `editAwaitQuery(statement, callText, callbackText, names, typed?)` builds a continuation edit. The caller owns semantic and scheduling decisions.


Fact types: `Location` (relative path, zero-based JSSG start/end byte offsets, one-based line/column), `Located` (JSSG node and location), `BindingFact`, `SchemaFact`, `FieldFact`, `ModelFact` (including an inferred one-write binding), `IndexFact`, `HookFact`, `ConnectionFact`, `SettingFact`, `QueryFact` (receiver, origin, forms, arguments, and statically known filter fields), `MongooseFacts`, `Node`, and `InspectOptions`. Use nodes from `parse(file)` if passing edits to `commitChanges()`.

Inside a JavaScript file callback:

```ts
import { parse } from "codemod/ast-grep";
import { inspect } from "@codemod-models/mongoose-8";

const { schemas, indexes } = inspect(parse(file), { semanticLanguage: "javascript" });
```

Reports v8 promise/query call forms, not legacy callbacks or removed operations. Bounded syntax: explicit imports/simple CommonJS requires and named aliases; static object keys; known schema/model/connection construction and query chains. Opaque dynamic schema composition is not inferred as complete.

## Security facts

Mongoose 8: model and document methods that write, delete and read, and the filter arguments that take query operators.

`mongoose().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sensitive actions**: on a model, `create`, `insertMany`, `insertOne`, `bulkWrite`, `bulkSave`, `updateOne`, `updateMany`, `replaceOne`, `findOneAndUpdate`, `findByIdAndUpdate`, `findOneAndReplace` are `db-write`; `deleteOne`, `deleteMany`, `findOneAndDelete`, `findByIdAndDelete` are `db-delete`; `find*`, `countDocuments`, `estimatedDocumentCount`, `distinct`, `exists`, `aggregate` are `db-read`. On a document, `save`, `updateOne`, `replaceOne` write and `deleteOne` deletes.
- **Sinks**: the filter of every model query, update and delete method (the first argument; the second for `distinct`), the pipeline of `aggregate`, and `$where` (`nosql`).
- **Sanitizers**: `sanitizeFilter` (`nosql`).
- Same facts as Mongoose 9 except `findAndCount`, which 8 does not have. Models declared in another file reach these facts through `types` (`Model`, `Document`, `HydratedDocument`).
- Verified against mongoose 8.24.12 (`types/models.d.ts`, `types/document.d.ts`, `types/index.d.ts`). The most-used major (docs/security-models/data/most-used-majors.json); see `docs/security-models/verification/majors-injection-stores.json`.

It knows only `mongoose`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 8.24.12; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.

## Tests

With this repo's workspace dependencies installed (codemod 2.2.1), run `npm test` and `npm run typecheck` here. The tests compare fact snapshots and check that no target files change.
