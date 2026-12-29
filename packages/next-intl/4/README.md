# next-intl 4: plugin extension fact

`stringPluginPreservesPageExtensions(dir)` checks a direct, readable npm
installation. With a literal request-config path and an ordinary config object
with own data properties, the proved implementations preserve the presence
and value of `pageExtensions`. This does not prove any other config property,
any other factory overload, or that the plugin integration can be migrated.
The check never runs the app or plugin and never installs anything.

`./invocation` recognizes the single direct default import, literal path, and
sole call of the resulting top-level constant in a default export. The caller
supplies config syntax and resolution checks and must prove an ordinary,
unchanged object. Only after checking the installation can a consumer rely on
the plugin writing at most `turbopack`, `experimental`, `webpack` and `env`.

The model matches the exact installed version, plugin export map (including
condition order), and hashes of the CJS entry, both ESM entries and the
internal files they can load on this overload. It rejects package
self-references, nested package scopes, competing plugin-local dependencies,
symlinks the engine cannot follow, and missing or changed verified files.
Eager `@eloqnt/extractor` and `@eloqnt/messages` imports in newer releases
require exact ordinary sibling installations with the recorded manifests'
owner, version and exports and the verified files. The pre-existing native
loader policy still requires readable ordinary sibling installs in the
supported release lines where applicable. Normal Node resolution, trusted
external dependencies and a stable filesystem remain assumptions. The
plugin's `next/package.json` lookup assumes an ordinary Next install; it
rejects a plugin-local shadow but does not validate Next or native package
contents. This does not verify custom loaders or other plugin features.
Extraction-only codecs and their user-selected
modules are out of scope for a literal request path.

## Release evidence

The registry snapshot before 2026-12-29 UTC had 80 stable 4.x releases and 32
betas. Each received the same artifact inspection and all six runtime probes:
CJS require, default ESM import and development-condition ESM import, each
under both production and development `NODE_ENV`. The sweep used Node
24.24.0, npm 11.21.3 and Next 16.4.6.

- **79 stable releases admitted.** The npm tarballs—not packument object key
  order—supply the plugin manifests and files.
- **4.13.7 refused.** It passed the runtime probes, but its `~1.15.47` SWC
  requires a different native loader line than this model verifies. The
  probe's sibling 1.16 install left the 1.15 loader nested under that release.
- **32 betas surveyed but not admitted.** Prereleases are outside this
  allowlist; two also used a different eager external loader (`chokidar`).

The probes record returned own keys and changed keys for omitted options, a
string, a request-path options object and a declaration options object, with
and without Turbopack. In these cases the only top-level additions or
replacements on ordinary objects were `env`, `webpack`, `experimental` or
`turbopack`. The precise keys vary with release and input. In particular,
4.0.0–4.0.2 use `experimental.turbo` and always add `env`; on Next 16, 4.8.0+
also configures Turbo with `TURBOPACK` unset, and 4.14.5+ can write
`_next_intl_base_path` inside `env`. Objects returned from sync or async
functions behaved like literal objects once resolved. Passing the function
or Promise itself did **not** preserve its produced config values; the
plugin treats it as the object passed in rather than invoking or awaiting
it. None of those calls or option variants widen the model's proof.

## Reproduce

From the repo root with workspace dependencies and Node 24 installed, use
an empty disposable directory under `.scratch/`. The generator installs
only the synthetic probe project (public npm, ignore scripts), pins direct
probe dependencies and constrains dependency publication dates to the
recorded snapshot. It saves `observations.json` in the disposable directory.

```sh
node packages/next-intl/4/scripts/generate-release-proofs.mjs --check .scratch/intl-proof
npm test -w @codemod-models/next-intl-4
npm run typecheck -w @codemod-models/next-intl-4
```

Use `--survey` to inspect without updating the table or `--write` to update
`src/releases.generated.ts` after reviewing the survey. New runtime
dependencies or resolution forms need a proof, not just a passing sample.
The normal tests also exercise the real codemod sandbox with installed
4.14.8, 4.14.9 and 4.17.5 and independently altered installations.

The independent compiler-setting proof is narrower than the release table:
only the fingerprinted **4.14.9** literal-string call was checked to retain
`compiler` and `experimental.useLightningcss`, with and without Turbo and
legacy `experimental.turbo`. See `tests/plugin.test.ts`. The Next reader also
requires a stable input and checks nested spreads before using this fact.

The fingerprints apply to the checked JavaScript closure, **not** to the whole
installation. The native-loader guard checks the sibling's name, supported
version range, conventional entry metadata, and nonempty readable entry; it
does not hash that entry or the native binary. Those dependencies are trusted.
