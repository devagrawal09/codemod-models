# Gaps in the Sinon 19 model

The jssg gaps in [../../vitest/3/GAPS.md](../../vitest/3/GAPS.md) apply.

## Not read (never guessed)

- **Restores are per file and order-free.** A restore anywhere in the file counts, before or after the double, in a hook or in a test, even on a path that never runs. A double restored by a shared helper or a root hook (`mochaHooks`) in another file counts as unrestored.
- **Doubles stored on objects** (`this.stub = sinon.stub(...)`, `ctx.stubs.get = ...`): `bindingKind` is `member` and `usesOf` finds nothing; `obj.method.restore()` still matches through the target.
- **Fake timers and servers** (`sinon.useFakeTimers()` and its `clock.restore()`, `fakeServer`): not doubles; the names resolve, nothing more.
- **`sinon.match` matchers and `sinon.assert` messages**: a double passed to `sinon.assert.*` is an `assertion` use; the matcher isn't read.
- **Mock expectations** (`sinon.mock(obj).expects("m").once()`): the chain is read as behaviors, `verify()` as call history.
