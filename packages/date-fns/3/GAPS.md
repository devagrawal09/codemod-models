# Gaps

- Direct file-local binding and call recognition, not project resolution or
  version checks. No v2 deep default imports, reassigned aliases, dynamic
  imports, re-exports, or flow through callbacks/objects. A possible shadow,
  write or escape suppresses calls for that local, even if some were genuine.
- Namespace recognition uses plain dot members, not computed strings. Pattern
  metadata reads raw unescaped quote strings only; it does not parse date-fns
  tokens, infer a locale or predict runtime formatting.
- The text builder does not parse source, reuse existing imports, choose an
  insertion position, or check function names against an export list. It
  reserves visible ASCII spellings in the full input, not names encoded with
  Unicode escape sequences. Editing consumers need to guard ambiguous scope
  and choose their edit placement.
