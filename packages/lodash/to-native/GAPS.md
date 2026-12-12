# Gaps

- Targets stock Lodash 4 method modules, with standard Array, String and Object built-ins. It does not
  detect monkey-patches, import mocks or require hooks, or polyfill native methods for older runtimes.
  In particular, check target support for `Array.prototype.includes` and `Object.values`.
- Handles only the direct aliases understood by the model. CommonJS requires must be in the leading
  literal/load prefix of a CommonJS file, before app code can hit an uninitialized binding.
  CommonJS requires of `lodash-es`, which need not return the default export, do not move.
- Leaves unknown receivers, optional/generic/commented calls, holes and spreads, default/rest
  callback parameters, async callbacks, and opaque or escaped bindings untouched. Array `includes`
  stays in TypeScript because Lodash accepts needles that its native type signature may reject.
- Nested eligible calls are skipped together when their edits overlap. A safe inner call under an
  unsupported outer call can still move. Unsupported bindings are not flagged inline; use the
  inventory for load and call facts.
- No dependency removal even when all visible loads disappear. Dynamic loads or external consumers
  are not proven absent.
