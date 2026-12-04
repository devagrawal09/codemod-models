# jssg gaps

- **A package can't export a step.** `step()` and `forEachFile()` callbacks are only extracted from the workflow file, so the models' pieces are plain functions a workflow calls inside `step(() => ...)`.
- **A step's values are JSON.** A model object, a parsed file or an edit can't cross from one step to the next, so every step builds its models again (`next()`, `tanstackStart()`), and a writer that needs to read takes the reader as an argument.
- **Edits don't say which file they change.** A writer returns the paths it creates or edits beside its changes (`written`), which is how the format step knows what the migration wrote.
- **A workflow sees only its target.** Files outside `-t` can't be read or written, so a monorepo whose shared packages need edits has to run at its root with `--param app=...`.
- **pnpm catalogs.** On an app's directory, `next: "catalog:"` points at a pnpm-workspace.yaml outside the target, so the version reads as unknown; `next().appRouterApp()` accepts 16 or unknown.
- **No dependency on an unpublished package.** Until the models are on npm, a workflow in another repo links this package with `"file:"` in its package.json and an `npm install`.
- **Deleting and recreating a file in one run.** `commitChanges` refuses `deleteFile` and `createFile` of the same path in one commit, and after a delete commit, `createFile` in a later commit still sees the file. The Dockerfile step rewrites each file with `forEachFile` and `file.write` instead.
- **`files.list` walks everything.** It doesn't skip what git ignores (node_modules, build output), so each call over a monorepo is slow; the asset step lists the app and its workspace packages with one brace glob.
- **No Dockerfile parser.** The Dockerfile step works on lines, with backslash continuations joined.
