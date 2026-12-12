# `@codemod-models/moment-2`

Read Moment 2 usage in JavaScript and TypeScript with public jssg APIs. This
model does not load Moment, translate its tokens, or decide what can migrate.

```ts
import { findCalls, inputOf } from "@codemod-models/moment-2";

// import m from "moment";
// m("2024-02-29").clone().format("YYYY-MM-DD");
for (const call of findCalls(root)) {
  console.log(inputOf(call), call.members.map((member) => member.name));
  // "iso-day", ["clone", "format"]
}
```

- `findBindings(root)` reports root default imports, standalone top-level `const m = require("moment")`, and opaque accesses (such as namespace imports, re-exports, dynamic imports and plugin modules).
- `usesOf(binding)` returns same-name identifier nodes, including potential shadows, writes and escapes. `callAt(binding, reference)` reads a direct factory and its fluent chain; `findCalls(root)` collects them. Factories and links carry nodes, arguments and optional/type-argument markers.
- `inputOf(call)` classifies no argument, decimal integer milliseconds, `new Date(...)`, a literal `YYYY-MM-DD`, or opaque input. The classification is syntactic, not a validation of date values.
- `configurationOf(root)` returns potential global settings (for example `moment.locale`, `moment.now`, prototype accesses and plugin/locale module loads), in source order.
- `replaceBinding(binding, text)` returns an edit for a recognized binding. Pass `""` to remove `import moment from "moment";` after accounting for all its uses and comments. The model does not commit edits.

See the [Moment inventory](../2-inventory) for a read-only consumer.
