# @codemod-models/next-14-request-api-report

Lists every request API use (`cookies()`, `headers()`, `draftMode()`, `params`, `searchParams`) in every Next.js 14 app of a target, per route. It edits nothing. It is built only on [`@codemod-models/next-14`](../14), to show a model used by a codemod that isn't a migration: `findApps`, `appOf`, `routeOf` and `findRequestApis` do all the Next.js work.

## Run it

```bash
codemod workflow run -w packages/next/14-request-api-report -t path/to/app
```

The last step's output, which the workflow also returns:

```json
{
  "apps": ["."],
  "uses": [
    { "file": "app/[id]/page.tsx", "route": "app:page /[id]", "api": "cookies", "access": "read", "line": 3 },
    { "file": "app/[id]/page.tsx", "route": "app:page /[id]", "api": "params", "access": "read", "line": 4 },
    { "file": "lib/session.ts", "route": null, "api": "cookies", "access": "awaited", "line": 2 }
  ],
  "routes": { "app:page /[id]": ["..."], "(not a route)": ["..."] }
}
```

`access` is `read` for a synchronous use (the normal use on 14, and what Next.js 15 makes async), `awaited`, or `passed` when the value is handed on as it is. A file that isn't a route file (a helper in `lib/`) is listed with `route: null`, under `"(not a route)"`. An app nested in the target that isn't on 14 is skipped.

To await the `read` ones, run [`@codemod-models/next-14-to-15`](../14-to-15).

## Tests

2 specs: the report on an inline app, and a target with no Next.js 14 app.

```bash
npm test
npm run typecheck
```
