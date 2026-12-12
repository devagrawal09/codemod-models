# Gaps in the Vitest 3 model

One line each: what the model needed, the workaround, what jssg would need. The gaps in
[../../react-router/5/GAPS.md](../../react-router/5/GAPS.md) (raw position edits refused,
TypeScript parameter properties, `javascript` grammar without `type_identifier`) apply here too.

- **No way to ask "is this name a global?"** `symbols().definition` answers nothing for a global, the same as for a name it couldn't resolve. Workaround: no definition means global, and globals count only with `test.globals` on. jssg: a `global: true` marker on unresolved references.
- **Config files are code.** The model reads `defineConfig({...})`, `defineConfig(() => ({...}))`, `mergeConfig(a, {...})`, a named const and `module.exports`; anything else (a config built by a helper, `defineWorkspace`, `vitest.workspace.*`, `test.projects`) is `unreadable` with the reason.

## Not read (never guessed)

- **Custom test APIs** (`test.extend(...)` fixtures used under a new name, `describe` wrappers): a call through a local that isn't the import isn't a test.
- **`expect` through a variable** (`const e = expect(x); e.toBe(1)`) and custom matchers' meaning: found as matchers with their names only.
- **`vi.mock` paths**: kept as written; the model doesn't resolve them to files or check that they match an import.
- **Workspace projects** (`test.projects`, `vitest.workspace.*`): one project per package or config directory.
