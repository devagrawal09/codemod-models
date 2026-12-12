# @codemod-models/web-platform-1

The web platform's APIs that Node.js, Deno, Bun and browsers share.

## Security facts

`webPlatform().fetch()`, `.webCrypto()` and `.security()` return the facts the security models
(`@codemod-models/security-facts-1`) read: where `fetch`, `Request`, `WebSocket` and `EventSource` send a
request, what `URL` carries, and what fixes the algorithm of each `crypto.subtle` method.

## Fetch: reads

- `findFetchCalls(root)`: every call to the global `fetch` (`fetch`, `globalThis.fetch`, `window.fetch`,
  `self.fetch`), skipping bare calls in a file that declares its own `fetch`. Each `FetchCall` has the
  `url` and `init` nodes, `options` (the init's plain properties), `method` (upper-cased, `"GET"` when
  absent, null when not a literal), `headers` as `[name, value]`, `body`, `json` (`x` of
  `JSON.stringify(x)`), `signal`, `timeout` (`ms` of `AbortSignal.timeout(ms)`), the `await` and the
  `response` name of `const res = await fetch(...)`.
- `fetchCallAt(node)`: the same for one call.
- `responseReads(name)`: what the code does with a response: body reads (`json`, `text`, ...) and whether
  they are awaited, fields (`ok`, `status`, ...), `headers.get`, and `other` for a response passed on.
- `objectProperties`, `stringValue`, `declaresName`: the literal readers the above use.

## Fetch: writes

Each returns text, or an edit for `commitChanges()`:

- `fetchCallText(parts)` / `replaceWithFetch(node, parts)`: `fetch(url, { method, headers, body, signal,
  redirect, ...extra })` from `FetchParts`. `json` writes `JSON.stringify(value)` and adds
  `content-type: application/json` unless the headers set one; `query` appends `URLSearchParams` to the
  URL (keeping a query it already has); `timeout` writes `AbortSignal.timeout(ms)`; `global: true`
  writes `globalThis.fetch`, `globalThis.JSON`, ... so local names can't shadow them.
- `replaceCalleeWithFetch(callee, global)` / `fetchCalleeText`: make a call's function the global fetch, keeping
  its arguments.
- `fetchInitText`, `withQueryText`, `jsonBodyText`, `timeoutSignalText`, `objectText`: the pieces.
- `responseBodyText(res, "json")` (`await res.json()`), `responseOkText(res)` (`res.ok`),
  `throwUnlessOkText(res)` (`if (!res.ok) throw new Error(...)`).

It knows only the platform: migrations from HTTP libraries read with their own models and write with these.

## WHATWG URL

`urlText({ input, base?, constructorRef? })` builds a constructor expression;
`replaceWithUrl(node, parts)` returns an edit. For example,
`urlText({ input: "requestPath", base: "origin" })` gives
`new URL(requestPath, origin)`.

Build reads with `urlFieldText`, `urlQueryText`, `urlSearchParamText`, and
`urlPathAndSearchText`. Where applicable they accept explicit fallback
expression text; none assume a legacy API's defaults. The last helper uses
a caller-supplied fresh name so the URL receiver is evaluated once.
`urlBindingText` and `replaceWithUrlBinding` write an aliased `URL` binding
from a caller-selected module, without disturbing other specifiers.

## Tests

```bash
npm test
npm run typecheck
```
