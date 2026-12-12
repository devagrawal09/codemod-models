# @codemod-models/request-2-inventory

Lists every `request`, `request-promise` and `request-promise-native` call in a repository, and what in
each one stands between it and `fetch`. Built only on [`@codemod-models/request-2`](../2). Edits nothing.

```bash
codemod workflow run -w packages/request/2-inventory/workflow.ts -t /path/to/repo
```

The run's output:

- `calls`: one row per call: `file`, `line`, `module`, `call` (`rp.post`), `method`, `url` (its text),
  `callback`, `use` (`await`, `then`, `stream`, `discarded`, `returned`, `value`), `streamMembers`
  (`pipe`, `on`, ...) and `blockers`.
- `bindings`: imports no call goes through: namespace and named imports, re-exports, `import()`, inline
  `require("request")...`.
- `counts`: calls, ready (no blockers), blocked, and each blocker's count.

Blockers: `stream` (the returned request is piped or listened to), `callback`, `dynamic-url`,
`opaque-options` (a variable or a spread), `dynamic-method`, `option:<name>` for options fetch has no
direct counterpart for (`qs`, `form`, `auth`, `jar`, `proxy`, `timeout`, `resolveWithFullResponse`, ...),
`unknown-option:<name>` for keys request doesn't document, and `defaults`, `jar`, `cookie` for the
calls that don't send a request. A call with no blockers is a candidate for
[`request-2-to-fetch`](../2-to-fetch), which is stricter still (literal absolute URLs, `json: true`, GET or POST).

## Tests

```bash
npm test        # tests/workflow.test.ts
npm run typecheck
```
