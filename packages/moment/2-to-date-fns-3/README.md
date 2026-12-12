# `@codemod-models/moment-2-to-date-fns-3`

Moves **direct, allowlisted Moment 2 formats** to date-fns 3. Reads the old
code using `@codemod-models/moment-2`, writes new calls/imports using
`@codemod-models/date-fns-3`, and reports everything recognized but left for
manual review instead of adding source TODO comments.

```js
// Before
import moment from "moment";
const label = moment(new Date(2020, 0, 31)).format("YYYY-MM-DD");

// After
import { format as __dfFormat, isValid as __dfIsValid } from "date-fns";
const label = (((__formatDate) => __dfIsValid(__formatDate)
  ? __dfFormat(__formatDate, "uuuu-MM-dd") : "Invalid date")(new Date(2020, 0, 31)));
```

Runs on a default import or a standalone top-level CommonJS const require,
including aliases. Reads only direct `m(...).format("...")` with no optional
or generic-call syntax. Inputs: `m()`, signed decimal integer milliseconds
(up to 15 digits, excluding the spelling `-0`), `m(new Date(...))` with an
apparently unshadowed `Date`, or an ISO calendar-day string (`m("2024-02-29")`,
using `parseISO`). Timezone-bearing strings, arbitrary input values and
Moment chains remain unchanged. The generated code evaluates its date once,
preserves Moment's default invalid-date string and uses `uuuu` for the
extended calendar year (not `YYYY` for a week-numbering year or `yyyy` for
year-of-era).

The entire pattern must be one of: `YYYY-MM-DD`, `YYYY-MM-DD HH:mm:ss`,
`YYYY-MM`, `YYYY`, `MM/DD/YYYY`, `DD/MM/YYYY`, `DD.MM.YYYY`, `HH:mm`,
`HH:mm:ss`, `HH:mm:ss.SSS`. No localizations, ordinals, timezone/week tokens,
arbitrary literals, escaped strings or template patterns.

The workflow checks the target for observable shared Moment settings,
Moment locale/plugin imports and direct date-fns `setDefaultOptions` calls
before editing. Report fields: `files` with moved counts and one-based
`flagged` locations/reasons, `configuration` with blocking source locations,
and `leftForYou` with filenames needing review. Mixed files retain the
Moment binding; only a completely moved binding is replaced. Install
date-fns 3 yourself before running the new code; keep Moment until the
remaining usages are gone. The workflow does not edit manifests or lockfiles.

To compose it, call `migrateFile(root, { configured })` and commit the returned
`changes`; pass the shared configuration result if you have scanned the target.
`translatePattern(pattern)` returns the exact mapped pattern or `null`.
See [GAPS.md](GAPS.md) for the policy and all differences from Dot's fixtures.
