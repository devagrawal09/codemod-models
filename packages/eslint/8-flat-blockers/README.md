# @codemod-models/eslint-8-flat-blockers

Lists, for each ESLint 8 legacy config in a project, what blocks its move to flat config, and the
`/* eslint-env */` comments flat config ignores. It is a small codemod built only on
[`@codemod-models/eslint-8`](../8), to show the model works on its own, outside a migration. It edits
nothing.

```bash
codemod workflow run -w packages/eslint/8-flat-blockers/workflow.ts -t /path/to/project
```

| Kind | What |
| --- | --- |
| `needs-running` | the config runs code besides its export, or has values that aren't literals (`require()`, `__dirname`, spreads), or YAML anchors |
| `custom-parser`, `processor` | `parser` other than espree, `processor`, at the top or in an override |
| `path-extends` | `extends: "./base.js"` |
| `plugin-before-9` | a plugin or shareable config whose installed `eslint` peer doesn't take 9 |
| `not-installed` | a plugin or shareable config that isn't in node_modules (its peer is unknown) |
| `package-json` | package.json `"eslintConfig"` |
| `nested` | a config below the root: flat config has no cascade |

```json
{ "configs": [{ "file": ".eslintrc.js", "format": "js", "static": false,
                "blockers": [{ "kind": "custom-parser", "detail": "parser @typescript-eslint/parser" },
                             { "kind": "plugin-before-9", "detail": "eslint-plugin-old@1.2.0 takes eslint ^7.0.0 || ^8.0.0" }] }],
  "blocked": 1,
  "envComments": [{ "file": "src/a.js", "comments": [{ "line": 1, "envs": ["node", "mocha"] }] }] }
```

Configs and source files in packages on another ESLint major, or in none, are skipped.

## Tests

```bash
npm test
```
