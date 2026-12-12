# @codemod-models/lodash-4

Read Lodash 4 module loads and the direct calls of their local aliases. This model uses
[`js-modules-1`](../../js-modules/1) for the module facts and edits nothing.

```ts
import { inspect, bindingBlocker } from "@codemod-models/lodash-4";

const facts = inspect(root);
for (const load of facts.bindings) {
  console.log(load.module, load.member, load.local?.text(), bindingBlocker(facts, load));
  for (const call of load.calls) console.log(call.node.text(), call.args.map((arg) => arg.kind()));
}
```

| Helper | Returns |
| --- | --- |
| `inspect(root)` | Lodash loads in source order: module, member, binding form, local, underlying `ImportFact` or `RequireCall`, direct calls, and other same-spelled references. Also gives file-wide opaque syntax, `Object`, and ambiguous `require` facts. |
| `bindingBlocker(file, load)` | The first binding-level blocker to examining calls in isolation, or null. It does not decide native equivalence. |

```js
import transform from "lodash-es/map.js";  // default-import, member "map", local "transform"
const result = transform([1], x => x);    // a direct call, with array and arrow arguments
const find = require("lodash.find");       // const-require, member "find", local "find"
import _ from "lodash";                    // root package, no individual member
export { flatten } from "lodash-es";       // other form, no local
```

Consumers: [`lodash-to-native`](../to-native) and the read-only [`lodash-4-inventory`](../4-inventory).
Run `npm test` and `npm run typecheck` in this package.
