# `@codemod-models/moment-2-inventory`

Read-only workflow built only on [`@codemod-models/moment-2`](../2).
`codemod run .` reports Moment module accesses by file and line, direct
factory input shapes and fluent method names, format strings (or `null` for
nonliterals), other same-name uses, and potential global configuration.

For `m(new Date()).add(2, "days").format("YYYY-MM-DD")`, the inventory
reports `date-constructor`, `["add", "format"]`, and `["YYYY-MM-DD"]`.
It does not make or assess a migration and edits nothing. See [GAPS.md](GAPS.md).
