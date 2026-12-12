# @codemod-models/lodash-to-native

Move a conservative subset of individually loaded Lodash 4 utilities to native JavaScript.
Reads calls with [`lodash-4`](../4) and removes unused loads with [`js-modules-1`](../../js-modules/1).
Run this directory as a Codemod workflow, or call `migrateFile(root)` in a step and pass its returned
`changes` to `commitChanges()`. It also returns `migrated` (calls) and `removed` (loads).

```js
// Before
import map from "lodash/map";
export const values = map([1, 2], n => n + 1);

// After
export const values = ([1, 2]).map(n => n + 1);
```

| Lodash | Native, when |
| --- | --- |
| `map`, `filter`, `find` | A dense array literal and a synchronous zero- or one-parameter arrow; an annotated parameter also works. No iteratee shorthand or extra arguments. |
| `includes` | A dense array literal in JavaScript, or two string literals; the optional offset is a plain integer literal and, for strings, nonnegative and within the receiver length. |
| `keys`, `values` | A plain object literal, dense array literal or string literal; no identifier named `Object` in the file. |
| `assign` | Two or more plain object literals, and no identifier named `Object` in the file. |

A plain object here has only ordinary explicit data properties: no spreads, methods, computed keys,
or `__proto__`, `constructor`, or `length`. The workflow leaves unsupported calls alone and drops a
load only if all its uses moved. It retains a bare `export {};` when the last ESM marker would otherwise
be lost. It does not edit dependency manifests.

The JS and typed fixtures from Dot batch 5 are checked through the published engine, testing exact
outputs apart from the ESM marker and rerunning every case to test idempotence. Run `npm test` and
`npm run typecheck` here.
