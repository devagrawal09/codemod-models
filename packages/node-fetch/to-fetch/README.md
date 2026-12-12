# @codemod-models/node-fetch-to-fetch

Moves buffered node-fetch 2 and 3 calls to the global `fetch` (Node 18 and later). It reads with
[`@codemod-models/node-fetch-2`](../2) or [`@codemod-models/node-fetch-3`](../3), picked by the node-fetch
range the nearest package.json declares (3 when none), and writes with
[`@codemod-models/web-platform-1`](../../web-platform/1). The Node target guard is
[`request-2-to-fetch`](../../request/2-to-fetch)'s `oldNodeTarget`, with Serverless runtimes on.

It rebuilds, on the models, Dot's standalone `node-fetch-to-native-fetch` codemod (batch 5). Its 14
transform fixtures and 5 target fixtures are this package's specs, unchanged, each run twice; all match.

```bash
codemod workflow run -w packages/node-fetch/to-fetch/workflow.ts -t /path/to/repo
```

## What it changes

A binding (`import fetch from "node-fetch"`, `const fetch = require("node-fetch")[.default]`) moves only when
every use of it is a call native fetch answers the same way; then the binding goes and each call becomes
`globalThis.fetch(...)` with its arguments unchanged:

- the URL is an http(s) string literal, a `new URL(...)` or another expression (not an object or a literal of
  another type);
- the init, inline or a single-use top-level `const`, has only a literal `method`, `redirect` `follow` or
  `error`, a string `body` (not on GET or HEAD) and literal `accept`, `accept-language`, `content-type`,
  `user-agent` or `x-*` headers;
- the response is read only by `json()`, `text()`, `headers.get`/`has` of a literal name other than
  Set-Cookie, and read-only fields (`ok`, `status`, `statusText`, `url`, `redirected`, `bodyUsed`), through
  `(await f(...))`, `const res = await f(...)` or `f(...).then(res => ...)`.

Anything else (streams and `buffer()`, agents and node-fetch's own options, `redirect: "manual"`,
`Headers` and other named imports, `headers.raw()`, responses that escape, `import "node-fetch"`, `import()`,
a local `globalThis`) gets one
`/* TODO(node-fetch-to-native): Check remaining node-fetch usage ... */` above the statement, once.

When the target permits a Node below 18, each binding gets
`/* TODO(node-fetch-to-native): Node <18 allowed by <evidence>; keep node-fetch. */` instead; a later run on an
upgraded target removes that TODO as it moves the binding. package.json is left alone.

## Helpers

`src/index.ts` exports `migrateFile(root, { oldNode, major })` (`{ changes, migrated, flagged }`), `TODO`,
`MARKER`, `oldNodeTodo` and `oldNodeTarget`.

## Tests

```bash
npm test        # tests/fixtures.test.ts (Dot's 14 fixtures), tests/workflow.test.ts (5 target fixtures, a node-fetch 2 app)
npm run typecheck
```

See [GAPS.md](GAPS.md).
