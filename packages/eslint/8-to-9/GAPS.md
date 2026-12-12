# Gaps in eslint-8-to-9

## Against Dot's eslintrc-to-flat-config

All 8 transform fixtures and all 3 workflow fixtures produce Dot's trees exactly, twice over, both
through `migrateConfig` per file (Dot's jssg test) and through `workflow.ts` on all 11 (Dot's
`check-workflow.sh`). The differences are on purpose, and no Dot fixture exercises them:

- **package.json moves to ESLint 9** (`extra.test.ts`; no Dot fixture declares eslint). Dot never edits manifests. This workflow bumps `eslint` to `^9.39.0` and adds `@eslint/eslintrc ^3.3.1` and `@eslint/js ^9.39.0` (which the new file loads) only when nothing in the run was left for you and every plugin and shareable config the moved config loads accepts ESLint 9 by its installed `eslint` peer. Otherwise package.json stays, and a plugin whose peer stops at 8 is reported by name and version.
- **Another ESLint major** (package.json declares `eslint` 7, say) is left alone and reported; Dot doesn't check versions. A package already on 9 with an `.eslintrc` still moves.
- **YAML Dot flags that the ESLint 8 model reads**: folded and literal block scalars, multi-line plain scalars, empty values (null), hex and octal integers. Dot flags them ("YAML anchors, tags, multiline scalars or empty values need review"); this package moves them with js-yaml's values. Anchors, aliases and tags are still flagged, with the model's reason (`config syntax needs manual review: YAML anchors, aliases or tags.`) instead of Dot's.
- **The extensionless `.eslintrc` is read as YAML**, as ESLint 8 reads it (js-yaml, which takes JSON too). Dot reads it as JSON when it starts with `{`, else as YAML; the results agree on the `extensionless` fixture.
- **JSON configs and unreadable reasons**: a `.eslintrc.json` left for you is listed in the run's `leftForYou` instead of a `console.warn`; neither changes the file, as with Dot. Reasons for unreadable JSON or YAML are the model's (`syntax errors`, `a duplicate key: x`) instead of Dot's `unrecognized config syntax`.

## Not moved (left for you, as Dot leaves them)

- **Native flat config** (`js.configs.recommended`, plugin objects, `globals` for `env`) instead of FlatCompat: the ESLint 9 model can write it (`setRule`, `ensureImport`, `appendElement`), but which plugins ship flat configs isn't something the models know.
- **Lint scripts** (`eslint --ext .js,.ts`, `ESLINT_USE_FLAT_CONFIG`) and the `.eslintignore` file itself.
- **Inline `/* eslint-env */` comments**, which flat config ignores: `@codemod-models/eslint-8-flat-blockers` lists them.

## jssg

The model gaps in [../8/GAPS.md](../8/GAPS.md) and [../9/GAPS.md](../9/GAPS.md) apply.
