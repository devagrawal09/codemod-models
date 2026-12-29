# Request-time connection fixture

Synthetic must-migrate fixture, Dec 28 2026. One non-ESM root npm package; intended Node 24 / npm 10.9.9. Exact pins: Next 16.4.6, React and React DOM 19.2.4, TypeScript 6.0.2, @types/node 24.10.1, @types/react 19.2.7, @types/react-dom 19.2.3. Strict/bundler TypeScript. No auth or external services.

A GET App Router handler awaits the public `connection` export from `next/server`, then reads harmless query and header data. Both should reflect the current request rather than a precomputed body. The page and layout do not depend on that route. Migration must preserve request-time behavior and resolve the import; a stand-in missing the named export produces TS2305. No claim is made that merely reading request data proves `connection` alone caused dynamic rendering.

## Probe, on a disposable copy

With Node 24 and npm 10.9.9:

```sh
npm install --no-package-lock
npm run build
npm run start -- --hostname 127.0.0.1 --port 4735
# separate terminal, once ready:
curl -fsS -H 'x-garden-shade: amber' 'http://127.0.0.1:4735/api/pulse?marker=one'
curl -fsS -H 'x-garden-shade: blue' 'http://127.0.0.1:4735/api/pulse?marker=two'
```

Expected JSON bodies respectively: `{"marker":"one","shade":"amber"}` and `{"marker":"two","shade":"blue"}`. Verify baseline first, then repeat against the migrated copy and run its normal type/build checks. Stop only the process you started. Retain no dependencies, locks, generated files or build products.
