# Gaps and Dot parity

Dot batch 5's `moment-to-date-fns` is the fixture source. All 13 input files
are copied unchanged and run twice. The older batch 2 has the same cases and
does not add coverage for the format-only policy.

| Dot fixture | Here |
| --- | --- |
| `format-current` | Same conversion and invalid-date guard; emits unqualified `new Date()` only after a conservative name check, and uses the date-fns model's callback variable. |
| `format-invalid` | Same conversion including `"Invalid date"` instead of a throw; uses the date-fns model's callback variable. |
| `boundaries-arithmetic-clone` | No migration of arithmetic, boundaries, clone or `toDate`, even when chained. Flagged. |
| `commonjs-calendar-and-validity` | `daysInMonth` and `isValid` aren't formats. Flagged. A separate partial CommonJS test checks format emission. |
| `commonjs-timestamps` | `valueOf` and `unix` aren't formats. Flagged. A separate test formats a signed timestamp. |
| `comparison-diff` | No comparisons or differences. Flagged. |
| `iso-day` | No `toDate` or validity conversion; the methods are flagged. ISO day parsing is only used inside supported formats, checked separately. Zoned strings aren't migrated. |
| `partial-keep-import-and-helper-collision` | Leaves even the valid `isValid()` call; reports both sites. A separate mixed-format fixture checks helper collisions and a retained Moment binding. |
| `no-comment-loss` | No change, reported. Comments inside a candidate call or binding block replacement. |
| `no-dynamic-mutable-or-nonliteral-format` | No change, reported. No tracking stored values, no guessing dynamic/default formats or unsupported tokens. |
| `no-optional-chaining` | No change, reported. |
| `no-shadowed-binding` | No change, reported. Unknown bindings, possible rebinding, escapes or shadows cause a conservative file skip. |
| `no-timezone-or-custom-locale` | No change, reported. The workflow also blocks when it sees shared configuration in another scanned file. |

- Does not treat ordinary strings containing a package name as a module
  access; only known import/export/require shapes. Computed or escaped
  specifiers, aliases created by bundlers, external providers, indirect
  Moment and date-fns default configuration and arbitrary monkey patches
  cannot be proven absent. The migration assumes standard native `Date`,
  default English Moment and date-fns defaults, and the same local timezone.
  Audit wrappers and application initialization before running.
- No attempt to follow variable assignments or other files to a factory
  binding. Package majors are the caller's responsibility. No manifest,
  install, dependency graph, or Node-version inference.
- Skips non-simple Moment bindings, multiple module accesses in one file,
  ambiguous scope (`eval`, `with`, escaped identifiers, possible shadows or
  factory escapes), nested direct Moment calls, and syntax trees with `ERROR`
  nodes. For an ISO-day input no source-level `Date` identifier is used. For
  the other inputs any `Date` occurrence other than plain `new Date` is
  considered ambiguous.
- Uses public jssg file-backed replace edits and keeps unsupported code
  unchanged. Fresh imports don't merge with an existing date-fns import.
  When keeping Moment, the date-fns import/require is emitted immediately
  before it. A leading expression statement may get an explicit separator
  to avoid changing automatic semicolon insertion.
- Flags are structured workflow output, not inline TODOs. Recognition is
  intentionally narrow: e.g. an escaped/computed module load or an alias in
  a file that never imports Moment may not be reported by name.
