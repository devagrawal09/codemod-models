# Gaps in js-modules-1

- **Syntax, with a light scope check.** Shadowing (`function f(require)`, `const __dirname = ...`) is found by
  walking enclosing functions, blocks and the program for declarations of the name: parameters, `var`/`let`/
  `const` patterns, function, class and catch bindings, imports. `var` hoisting out of nested blocks and
  `eval`-introduced names aren't followed. `codemod/semantic`'s `symbols()` would be exact, but it needs a
  semantic-enabled step and the model's callers run in plain `forEachFile` steps.
- **Resolution is the target's files.** `resolveRequire` follows Node's CommonJS algorithm for relative
  specifiers (exact, `.js`/`.json`/`.node`, directory `main`, `index.*`), not `exports` maps, `NODE_PATH`,
  symlinks or bare package names. `esmSpecifier` doesn't read TypeScript's `.js`-for-`.ts` rewriting.
- **Syntax detection is Node 22.7+'s.** A `.js` file without `"type"` and with only ESM syntax is reported as
  `esm`/`syntax-detection`; older Node loads it as CommonJS and fails. Combine with `nodeTargetBelow` when
  that matters.
- **Top-level `await` isn't checked by `hasEsmSyntax`**: `import`/`export` and `import.meta` are.
- **Cycles** follow static relative loads only (no dynamic `import()`, no package self-references), and
  parse every listed file once per call.
- **The Node target reads the target, not the running Node**, and only package.json `engines.node`,
  `.nvmrc`, action `runs.using`, Serverless runtimes and CI YAML (GitHub Actions, GitLab, CircleCI, Travis,
  Azure). No `.node-version`, `.tool-versions`, Volta or Dockerfiles yet.
