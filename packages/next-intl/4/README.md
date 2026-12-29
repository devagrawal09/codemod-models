# next-intl 4: plugin extension fact

`stringPluginPreservesPageExtensions(dir)` answers only whether the direct readable
`node_modules/next-intl` installation in `dir` is the known npm 4.14.9 plugin.
For the single literal-string request-config overload, that implementation forwards
an ordinary config's `pageExtensions`. It does not evaluate application code or the
plugin, install anything, or say that any other next-intl behavior is migrated.

The check requires the known plugin export map and SHA-256 fingerprints of the CJS
entry and both development and production ESM entries and their internal static
import closure. A package self-reference, nested package scope, changed file or
export, unreadable file, or unknown version is not proved. The plugin's direct
native loaders must be readable ordinary sibling installs in the supported
release lines, not overrides under the plugin. The proof assumes normal Node
package loading, trusted external dependencies, and a stable filesystem. It
does not verify other package contents, custom loaders, or the runtime
environment. Symlinked or otherwise unreadable verified files are not accepted. The
fingerprints are derived from npm next-intl 4.14.9; the tests verify the closure and
run the library itself under CJS and both ESM conditions.

`./invocation` recognizes the single direct default import, literal path, and
sole call of the resulting top-level constant in a default export. The caller
supplies config syntax and resolution checks and must prove an ordinary,
unchanged object. Only after checking the installation can a consumer rely on
the plugin writing at most `turbopack`, `experimental`, `webpack` and `env`.
