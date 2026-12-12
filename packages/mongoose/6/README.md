# @codemod-models/mongoose-6

An independent npm model for Mongoose **6** only. Does not evaluate project code, connect to MongoDB, write files, or import another major. It uses public JSSG `codemod/ast-grep`, `codemod/ast-edit`, and `codemod/semantic`.

## Public API

- `major`: literal version, **6**.
- `inspect(root, options?) → MongooseFacts`: read bindings, schemas/fields, models, indexes, middleware, connections/settings, and model/document query call forms. Pass `{semanticLanguage: "javascript"}` (or the compatible TypeScript/TSX language) in a semantic-workspace context to resolve simple cross-file ESM imports; unresolved references are not silently guessed.
- `named(node)`, `propertyName(node)`, `objectProperty(node, key)`: static AST inspection helpers.
- `editQueryMethod(query, method)` returns a token edit for supported methods.
- `editSchemaStrictQuery(schema, value)` returns an optional edit for a static schema.
- `editReviewBefore(node, message)` returns a review-comment insertion.

Fact types: `Location` (relative path, zero-based JSSG start/end byte offsets, one-based line/column), `Located` (JSSG node and location), `BindingFact`, `SchemaFact`, `FieldFact`, `ModelFact` (including an inferred one-write binding), `IndexFact`, `HookFact`, `ConnectionFact`, `SettingFact`, `QueryFact` (receiver, origin, forms, arguments, and statically known filter fields), `MongooseFacts`, `Node`, and `InspectOptions`. Use nodes from `parse(file)` if passing edits to `commitChanges()`.

Inside a JavaScript file callback:

```ts
import { parse } from "codemod/ast-grep";
import { inspect } from "@codemod-models/mongoose-6";

const { queries } = inspect(parse(file), { semanticLanguage: "javascript" });
const callbackQueries = queries.filter((query) => query.form === "callback");
```

Recognizes selected callback-shaped arguments and legacy query methods supported by v6. Bounded syntax: explicit imports/simple CommonJS requires and named aliases; static object keys; known schema/model/connection construction and query chains. Opaque dynamic schema composition is not inferred as complete.

## Tests

With this repo's workspace dependencies installed (codemod 2.2.1), run `npm test` and `npm run typecheck` here. The tests compare fact snapshots and check that no target files change.
