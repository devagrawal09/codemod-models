# Gaps in the Chai 4 model

The gaps in [../../vitest/3/GAPS.md](../../vitest/3/GAPS.md) (no "is this a global" answer) apply:
a global `expect` is Chai's only when the file registers it or the caller says so (`globals`).

## Not read (never guessed)

- **`should` is process-wide.** Once any file calls `chai.should()`, every object has `.should`. The model reads `x.should` chains only in files that call `should()` or import `chai/register-should` (or with `should: true`).
- **What a plugin adds.** Words from `chai.use(...)` plugins are `unknown` parts; the model doesn't open the plugin.
- **`chai.should().exist(x)`** without a binding, `chai.config` writes, `chai.Assertion.addMethod`, `chai.util`: not assertions.
- **Assertions through a variable** (`const e = expect(x); e.to.equal(1)`): `chainFrom(node)` reads a chain from any node, but `findAssertions` starts only at `expect(...)`, `.should` and assert calls.
