# `@codemod-models/node-24`

`node()` supplies the existing built-in security facts. Its `util()` group
continues to expose the URL-related security facts.

`legacyUrlFacts(root)` reads uses of the legacy parser from `url` and
`node:url`. It identifies ESM namespace/default and named imports, top-level
CommonJS `const` namespace, destructured and member bindings, and direct
`require("node:url").parse(…)` calls. It returns parser calls and escaped,
unstable or complex references. Calls include their argument nodes, literal
input when known, query/host flags, and whether the result is read inline,
read through a local `const`, destructured, or used another way.

```ts
import { legacyUrlFacts } from "@codemod-models/node-24";

// import { parse } from "node:url";
// const pathname = parse("/docs").pathname;
for (const binding of legacyUrlFacts(root).bindings) {
  for (const use of binding.uses) {
    if (use.kind === "call") console.log(use.call.input, use.call.consumer.kind);
  }
}
```

This is a file-local reader, not a proof of runtime binding identity. It
does not resolve indirect loads, cross-file aliases, or monkey-patching.
It skips ambiguous/shadowed/reassigned names rather than guessing.
