# Intl extension boundary

- Date: Dec 28 2026.
- Kind: synthetic must-migrate fixture; `control/` is a model-level near-miss, not a verified runtime control.
- Pins: Next 16.4.6, next-intl 4.14.9, React and React DOM 19.2.4, TypeScript 6.0.2, @types/node 24.10.1, @types/react 19.2.7, @types/react-dom 19.2.3. Single root npm package, no `type: module`; npm 10.9.9 and Node 24 are intended.

## Rule and expected result

A plain Next config wrapped by stock `createNextIntlPlugin` with a literal request-config path does not thereby alter `pageExtensions`. Treat the wrapper as transparent **for this extension-discovery question only**; it may affect other framework capabilities. The standard root `middleware.ts` is the active legacy middleware and is the migration target. `middleware.check.ts` is a sibling decoy, not a second default candidate. Both are harmless and have distinct headers; neither implements auth. Refusing before writing solely because this stock wrapper could change extensions is the false uncertainty this fixture tests. Preserve behavior and do not migrate the decoy.

The separate control illustrates why arbitrary wrappers cannot receive that same assumption: `control/opaque-wrapper.ts` explicitly replaces `pageExtensions`. Its alternative extension may influence discovery; this is a model-level near-miss only, not a claim that Next 16.4.6 activates that particular middleware file under this control. The control files are reference inputs, not another package or an active configuration.

## Run

From this directory, using Node 24 and npm 10.9.9, run:

```sh
npm install --no-package-lock
npm run dev -- --hostname 127.0.0.1 --port 4735
# in another terminal, after startup:
curl -i http://127.0.0.1:4735/
```

The recorded Next production response was HTTP 200 with `x-orchard-middleware: ordinary`, not `alternate`. Stop the server by its own process ID. Run the migration separately and check that the same header remains. Remove generated `node_modules`, `.next`, and generated Next files before retaining the source-only fixture.
