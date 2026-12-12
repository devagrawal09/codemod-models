# @codemod-models/lodash-4-inventory

List Lodash loads by file and line, with local aliases, their direct calls and argument shapes, and
whether other uses block reasoning about the binding. No edits. The only model dependency is
[`lodash-4`](../4); the report does not run the native migration.

```js
import m from "lodash/map";
const result = m([1, 2], n => n + 1);
```

Reports one `lodash/map` load with local `m`, member `map` and one direct call on line 2 with `array`
and `arrow_function` arguments. The summary counts loads and direct calls.

Run `npm test` and `npm run typecheck` in this package.
