# Gaps and differences

- The Node model uses file-local AST facts. It ignores shadowed or multiply
  declared names, non-`const` or nested CommonJS bindings, re-exports as
  binding sources, dynamic loads and indirect aliases. Direct parser
  references that escape can be reported, but their downstream calls are not
  inferred. There is no cross-file analysis for mutation of the built-in.
- The migration intentionally handles only simple ASCII HTTP(S) / root-relative
  URL shapes. Dynamic values, credentials, percent escapes, IDNA/Punycode,
  normalization-sensitive path segments, host-parsing options, and other
  schemes need review. Host, port and href reads with explicit default
  ports are not moved. Root-relative href and host reads are not moved.
- It will not turn an escaping, exported, written, typed or otherwise
  unsupported legacy object into a `URL`. Optional accesses, whole parsed
  query objects and repeated decoded query keys also stay legacy.
  The migration preserves CommonJS rest destructuring by keeping the old
  parser property rather than changing what gets copied into the rest object.
- Compared with Dot, validation is a little stricter: unknown or mutable
  parser bindings are not rewritten; observed module-object writes/escapes
  prevent conversion, including other parser calls in the file; calls used
  as methods and overlong host labels aren't migrated. All 14 Dot batch-5
  before/after pairs still match.
- TODO detection accounts for jssg's UTF-8 byte edit offsets when the source
  contains Unicode. `insertBefore()` formats a new statement/list item, not
  an inline prefix. The workflow uses zero-width node edits to keep both
  the file identity and the existing formatting. A second run doesn't
  duplicate TODOs.
