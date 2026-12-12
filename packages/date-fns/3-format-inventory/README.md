# `@codemod-models/date-fns-3-format-inventory`

Read-only workflow built only on [`@codemod-models/date-fns-3`](../3).
`codemod run .` lists `format` calls by file, line, import path and call
spelling, with the pattern literal (or `null` for a nonliteral), raw pattern
and options expressions, and whether the call is optional.

For `df.format(date, pattern, opts)` the report records `pattern: null`,
`patternSource: "pattern"`, `options: "opts"`. It does not interpret tokens,
rank pattern safety or edit anything. See [GAPS.md](GAPS.md).
