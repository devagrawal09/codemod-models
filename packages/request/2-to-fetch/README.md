# @codemod-models/request-2-to-fetch

Moves simple JSON calls of `request`, `request-promise` and `request-promise-native` to the global `fetch`
(Node 18 and later). It reads with [`@codemod-models/request-2`](../2) and writes the fetch call with
[`@codemod-models/web-platform-1`](../../web-platform/1).

It rebuilds, on the models, Dot's standalone `request-to-native-fetch` codemod (batch 5). Its 19
transform fixtures and 12 target fixtures are this package's specs, unchanged, each run twice; all match.

```bash
codemod workflow run -w packages/request/2-to-fetch/workflow.ts -t /path/to/repo
```

Run it on the repository root so the Node guard sees package.json, `.nvmrc` and CI files.

## What it changes

| request | fetch |
| --- | --- |
| `await rp({ uri: "https://...", json: true })`, `await rp.get(url, { json: true })` | `await globalThis.fetch(url, { method: "GET", headers: { "accept": "application/json" } }).then(...)`, the body parsed as request does, non-2xx rejected with an Error carrying `statusCode` and `error` |
| `await rp.post(url, { json: true, body: {...} })` | the same with `content-type`, `body: globalThis.JSON.stringify(...)` and `redirect: "manual"` |
| options in a single-use top-level `const` literal | inlined; the `const` removed |
| `(await promisify(request)(opts)).body` | the fetch, with the `promisify` binding (and `util`, when unused) removed |
| `request(url, { json: true }, (err, _res, body) => ...)`, a discarded call whose callback ignores the response | the fetch, with the callback called once on either branch |

The binding (`require`/default import) is removed when every use moved. Anything else gets one
`/* TODO(request-to-fetch): Review callback, stream, option, and error semantics. */` above the binding or
statement, once: streams, callbacks that read the response or error fields, `defaults()`, namespace and
named imports, re-exports, `import()`, dynamic URLs or options, `qs`, `auth`, `timeout`, full responses,
`PUT`/`DELETE`, calls inside `try` (they may test request's error classes), nested calls.

When the target permits a Node below 18 (`engines.node`, `.nvmrc` including `lts/<old>` aliases, a GitHub
action's `runs.using`, CI `node-version` values and matrices), each binding gets
`/* TODO(request-to-fetch): Skipped; <evidence> permits Node below 18. ... */` instead and nothing moves.

package.json is left alone: `request` stays where flagged uses remain. The workflow returns `files` (moved
and flagged counts) and `leftForYou`.

## Helpers

`src/index.ts` exports `migrateFile(root, { oldNode, callbacks })` (`{ changes, migrated, flagged }`),
`fetchFor(call, rejectStatus, indent)` (the fetch expression for one `RequestCall`), `flag`, `TODO`,
`oldNodeTodo`, and `oldNodeTarget(path, { serverless })` / `admitsOldNode(range)`, the Node target guard, re-exported from
[`js-modules-1`](../../js-modules/1), where it lives.

## Tests

```bash
npm test        # tests/fixtures.test.ts (Dot's 19 fixtures), tests/workflow.test.ts (12 target fixtures, report)
npm run typecheck
```

See [GAPS.md](GAPS.md).
