# @codemod-models/request-2

request 2 (2.88, the last release) and its promise wrappers `request-promise` and `request-promise-native`,
which take the same options. It reads; its one edit is `removeBinding`.

```ts
import { findBindings, findCalls } from "@codemod-models/request-2";

for (const call of findCalls(root)) {
  call.method;          // "POST" for rp.post(...), the `method` option, "GET" by default
  call.url?.text();     // the first argument, or `uri` / `url` of the options
  call.options?.get("json");
  call.options?.unknown; // keys request doesn't document
  call.callbackParams;  // { error, response, body } of (err, res, body) => ...
  call.use;             // "await" | "then" | "stream" | "discarded" | "returned" | "value"
}
```

## Reads

- `findBindings(root)`: every way the file reaches the modules, as `RequestBinding`s with a `form`:
  `import-default`, `import-namespace`, `import-named`, `require` (a `const x = require(...)`),
  `require-inline` (`require("request").defaults(...)`, destructuring), `reexport`, `dynamic-import`,
  `import-type`, and `defaults` for `const api = request.defaults({...})` on a binding above. `promise`
  says whether calls return promises (request-promise) or a `Request` stream (request); `simple` says the
  binding is one plain top-level declaration with no comment or type annotation.
- `findCalls(root)`: every call through a named binding. `RequestCall` has the `member` (`get`, `post`,
  `del`, `defaults`, `jar`, ...), `kind`, `method`, `verb`, `url`, `options` / `optionsArg`, `callback`
  and its `callbackParams`, and `use`: what the code does with the returned value (`stream` with the
  `streamMembers` called on it: `pipe`, `on`, ...).
- `callAt(ref, binding)`, `usesOf(binding)` (identifiers with the binding's name: by name, not scope, so
  a parameter that shadows it shows up as a use that isn't a call), `optionsOf(node, promise)`,
  `moduleOf(stringNode)`.
- `OPTIONS`, `PROMISE_OPTIONS`, `VERBS`, `MEMBERS`: the documented API.

## Edits

- `removeBinding(binding)`: empties the binding's statement.

It knows only request and its promise wrappers. What a call becomes is for a migration to decide, e.g.
[`request-2-to-fetch`](../2-to-fetch).

## Tests

```bash
npm test        # tests/model.test.ts, through the engine (quickjs)
npm run typecheck
```
