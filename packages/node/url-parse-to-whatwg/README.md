# Node `url.parse` → WHATWG `URL`

Run with `codemod run .` from this package. `migrateFile(root)` returns edits
and counts for another workflow to compose. It reads through
`@codemod-models/node-24` and writes through `@codemod-models/web-platform-1`.

```js
// Before
import { parse } from "node:url";
console.log(parse("https://example.com/docs").pathname);

// After
import { URL as CodemodURL } from "node:url";
console.log(new CodemodURL("https://example.com/docs").pathname);
```

The migration needs a known, simple HTTP(S) or root-relative input and
only supported reads of the result. It preserves `null`, empty query/hash
suffixes, and missing decoded query keys where the APIs differ. Relative
inputs use an inert base for path/query/hash reads only; the base never
becomes an observable authority. The legacy binding stays when anything
still uses it. Calls that need review get one inline `TODO(node-url-parse)`
where an annotation fits, and are counted in workflow output.

All 14 Dot batch-5 fixture pairs are preserved. See [GAPS.md](GAPS.md) for
intentional limits and additional safeguards.
