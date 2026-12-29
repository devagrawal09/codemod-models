# ECMAScript model

`@codemod-models/ecmascript-2025/data-expression` offers a bounded,
non-evaluating kind check for ordinary immutable data expressions. It recognizes
string literals, arrays of strings and their spreads, `join` and `includes` on
those arrays, string templates, and a caller-proved optional string
read with a string `??` fallback. It also recognizes splitting a known string
with a literal separator, mapping a single-parameter `x => x.trim()` callback,
and filtering with the explicitly enabled unshadowed `Boolean` binding. A
conditional is recognized only when its condition and both value kinds are
known; optional strings can be interpolated using JavaScript string coercion.
Plain JSON-like records and arrays of those records may be spread into data
arrays, but are never treated as string arrays for `join`. Other calls and
computed properties return null, not a guess.

The caller must supply only bindings already proved immutable and unchanged,
supply only side-effect-free stable reads to the optional key callback,
prove `Boolean` is unshadowed before enabling its interpretation, and supply ordinary JavaScript built-ins. The helper does not compute a value or
prove a config option is a literal. Its use in another static checker does not
make that checker's own surrounding statements safe.

`isImportType(call)` from `@codemod-models/ecmascript-2025` recognizes
the AST's erased TypeScript `import("...").T` and `typeof import("...").T`
forms. It checks the position of that import, not whether any enclosing
statement mentions a type. Dynamic imports in value operands, including under
a cast or JavaScript `typeof`, and unrecognized parser shapes are not proved erased.

`@codemod-models/ecmascript-2025/literals` reads cooked strings, identifier
names, literal properties and numeric literals without executing target code.
These helpers are shared by the Next and ESLint config readers. Dynamic keys
and substituted templates stay unknown.
