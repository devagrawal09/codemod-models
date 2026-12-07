# @codemod-models/validator-13

validator: string validators and sanitizers; the strict ones (numbers, UUIDs, alphanumerics, an allow-list) rule out injection text.

`validator().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Checks**: `isInt`, `isNumeric`, `isDecimal`, `isFloat`, `isUUID`, `isAlphanumeric`, `isAlpha`, `isHexadecimal`, `isMongoId`, `isBoolean`, `isIn`, `isULID`, `isSlug`, `isISO8601`, `isDate`, used in a condition, guard any sink. `isAlpha` and `isAlphanumeric` with an `ignore` option let the ignored characters through; `isDate` passes `/` (directory parts, never `..`). `isURL`, `isFQDN` and `isIP` are not checks for a URL sink: a valid URL can still point anywhere.
- **Sanitizers**: `toInt`, `toFloat`, `toBoolean`, `toDate` (any sink: a number, a boolean, a Date or null); `escape` (HTML).
- Verified against validator 13.15.35 (`lib/*.js`) and `@types/validator` 13.15.11 with a probe; see `docs/security-models/verification/command-path-http-platform.json`.

It knows only `validator`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 13.15.35; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
