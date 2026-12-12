# @codemod-models/eslint-9-redundant-rules

Lists, per ESLint 9 flat config, two kinds of rule settings that do nothing: a rule a later config
object sets again for the same `files` and `ignores` (the earlier setting never applies), and a rule
turned `"off"` that nothing before it turns on (a rule only runs when a config enables it). It is a
small codemod built only on [`@codemod-models/eslint-9`](../9), to show the model works on its own,
outside a migration. It edits nothing.

```bash
codemod workflow run -w packages/eslint/9-redundant-rules/workflow.ts -t /path/to/project
```

```json
{ "files": [{ "file": "eslint.config.js", "unreadable": null,
              "overridden": [{ "rule": "semi", "line": 3, "by": 5, "same": false }],
              "deadOffs": [{ "rule": "no-console", "line": 3 }] }] }
```

- Only literal config objects are compared. After a spread, a reference (`js.configs.recommended`) or a
  call, anything may be on, so later `"off"` settings aren't counted.
- A later severity-only setting (`quotes: "warn"`) keeps the earlier options in flat config, so it
  doesn't override an earlier setting that has options.
- Configs in packages on another ESLint major, or in none, are skipped; a config built by code is listed
  with the reason it couldn't be read.

## Tests

```bash
npm test
```
