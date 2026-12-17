# Follow-up: client navigation into a page whose param hides a `/` or `\`

Not done on `dev/next-start-param-encoding`, by decision: it changes a reviewed check (`localPage` in
`stand-ins/next/request.ts`), so it gets its own review.

## What happens now (macOS, Next.js 16.2 against the migrated app, `tests/tools/param-encoding.mjs`)

| row | Next.js 16.2 | migrated |
| --- | --- | --- |
| document load of `/one/..%2F..` (`app/one/[slug]/layout.tsx` + `page.tsx`) | 200; page, layout and `useParams()` `slug: "..%2F.."`, `generateMetadata` `"../.."`, `usePathname()` `/one/..%2F..` | the same |
| client navigation from `/` by `<Link href="/one/..%2F..">` | same document, URL `/one/..%2F..`, the same values | same document, URL `/one/..%2F..`, the page never renders: TanStack's error UI ("Something went wrong! Show Error"); the server logs `refused a server function call: src/routes/one/$slug/route.tsx isn't part of the page this call came from` |

Why: a layout's server function runs only for the page the browser names (the `x-next-to-start-page` hint), and
`localPage()` drops a hint whose decoded segment holds `/` or `\` (`pathSegments`). A page's own function falls back to
its URL built from the call's params, so it isn't affected; a layout's has no such fallback. The same happens on
`493fdb3f`. It fails closed.

## Proposed narrow change

Accept such a hint, and only such a hint, when all of these hold:

1. `requestPath()` gives it as it is (no redirect to another spelling, no refusal);
2. it doesn't start with an encoded `//` or `/\` (`/^\/(?:%2f|%5c){2}/i`);
3. the app's router matches it exactly (`exactMatch`) to routes that include the calling function, with params equal
   to the call's (`agrees`);
4. the router rebuilds that match (`canonicalPath`) to exactly the hint's path.

(4) means only one-segment params qualify: `/one/..%2F..` rebuilds to itself. A catch-all item with an escaped `/`
(`/many/a%2Fb/tail`) rebuilds to `/many/a/b/tail` and would still be refused on client navigation (a document load
works). Everything else in `pageChecks` stays as it is.

Test it with the browser row in `tests/built-apps.test.ts` ("route params reach pages..."): its `navigation` entries
in `tests/fixtures/param-encoding/differences.json` would then disappear.
