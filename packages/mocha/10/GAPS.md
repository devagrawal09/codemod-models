# Gaps in the Mocha 10 model

One line each: what the model needed, the workaround, what jssg would need. The gaps in
[../../vitest/3/GAPS.md](../../vitest/3/GAPS.md) (no "is this a global" answer) and
[../../jest/29/GAPS.md](../../jest/29/GAPS.md) apply here too.

- **YAML configs are text.** The model reads flat maps (`key: scalar`, `key: [a, b]`, `- item` lists) itself; anchors, nested maps and block scalars are `unreadable`. jssg: a YAML grammar for `parse`.

## Not read (never guessed)

- **`context` and `specify` from `require("mocha")`**: Mocha's module exports neither (only the globals exist); the model reads them as Mocha's anyway, as Dot's codemod does.
- **The `exports` interface** (`module.exports = { "suite": { "test": fn } }`): no calls to read.
- **Configs built at runtime**, `--config` and `--package` paths, CLI flags in scripts: `values` is null with `unreadable`; one config per project directory.
- **`--require` setup files and root hooks** (`mochaHooks`): listed in `values.require`, not opened.
- **Whether a returned value is a promise**: `returned` holds what the callback returns; `async` is the only certain promise.
