# jssg gaps

- **A package can't export a step.** `step()` and `forEachFile()` callbacks are only extracted from the workflow file; the build copies the module-level functions a callback uses into its isolate, which is how one `workflow.ts` holds all the mapping.
- **A step's values are JSON.** A model object or a parsed file can't cross from one step to the next, so every step builds its models again (`next()`, `tanstackStart()`), and readers hand writers plain facts. Edits from `codemod/ast-edit` and file changes are JSON and do cross: the writers return them, and one step commits them all.
- **`dependencies()` edits and committed edits can't share a file in one step.** package.json is edited only through `dependencies()` (dependencies and scripts), so the step that writes every planned change can also commit every other change.
- **Edits don't say which file they change.** A writer returns the paths it creates or edits beside its changes (`written`), which is how the format step knows what the migration wrote.
- **A workflow sees only its target.** Files outside `-t` can't be read or written, so a monorepo whose shared packages need edits has to run at its root with `--param app=...`.
- **pnpm catalogs.** On an app's directory, `next: "catalog:"` points at a pnpm-workspace.yaml outside the target, so the version reads as unknown; `next().appRouterApp()` accepts 16 or unknown.
- **No dependency on an unpublished package.** Until the models are on npm, a workflow in another repo links this package with `"file:"` in its package.json and an `npm install`.
- **No whole-file replace.** A Dockerfile has no parser, so its new text can't be an edit; `docker().rewrite()` returns `deleteFile` + `createFile` of the same path, which `commitChanges()` takes in one commit.
- **`files.list` walks everything.** It doesn't skip what git ignores (node_modules, build output), so each call over a monorepo is slow; the asset step lists the app and its workspace packages with one brace glob.
- **No Dockerfile parser.** The Dockerfile step works on lines, with backslash continuations joined.
- **A workflow can't import its own templates.** The stand-ins are read with `packageFiles` from `codemod/files`, and two small rules they share with the workflow (how a font's classes are named) are written in both, with the fonts tests holding them together.
