# Gaps

- These are lexical facts without semantic setup. Name matches include
  possible shadowing/rebinding. `callAt` and `findCalls` report candidates, not
  proof that even a `require` is Node's. Consumers doing edits must check uses
  and reject ambiguous files. No package resolution or version inference.
- No data flow through assigned Moment instances, imports through wrappers,
  barrels or aliases, indirect calls, or parenthesized/typed receiver
  expressions. Member chains stop when the receiver escapes, or when a
  property is read rather than called. Computed members have no member name.
- Module and format literal reads only accept unescaped quote strings. Plugin
  findings are a conservative `moment/` and `moment-` prefix check on module
  accesses, not arbitrary strings. Configuration detection covers direct
  spellings, including namespace imports, computed access on a known binding
  and `require("moment").locale`-style accesses. This cannot rule out config
  hidden behind aliases, plugins loaded indirectly or consumers outside the
  scanned files.
