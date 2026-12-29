# Data expression add-on

Synthetic must-migrate fixture, Dec 28 2026. One non-ESM root npm package; Node 24 / npm 10.9.9 intended. Pins: Next 16.4.6, next-intl 4.14.9, React and React DOM 19.2.4, TypeScript 6.0.2, @types/node 24.10.1, @types/react 19.2.7, @types/react-dom 19.2.3. Strict TypeScript with bundler resolution. No custom page extensions, auth, or security configuration.

The stock literal-path next-intl wrapper is accompanied by unrelated data expressions: literal-array join, a conditional on literal-array includes of an environment value with a literal fallback, template interpolation of the resulting string, and spread of a statically bound literal array. These become innocuous Next `env` strings visible on the page. They do not establish that arbitrary wrappers or arbitrary calls are safe. The environment input is intentionally variable; the expression has no writes, and either branch yields a string. The ordinary legacy middleware is the migration target; `middleware.check.ts` is a default-extension decoy. Refusal merely because these data expressions prevent full config stability proof is the intended gap.

With `GARDEN_MOOD` unset, expected page values are `silver-meadow`, `garden:open`, and `moss/pebble/fern`. Set `GARDEN_MOOD=other` before starting Next to expect `garden:still`; restart between cases because Next config env values are evaluated at startup/build. A request should have header `x-orchard-middleware: ordinary`, not `alternate`. Re-run against a migrated disposable copy and compare observable output.


## List variant

The neighboring `GARDEN_DISPLAY` value splits optional `GARDEN_ITEMS` on a literal `|`, maps a unary trimming callback, filters with the unshadowed builtin `Boolean`, and conditionally spreads the resulting list or an empty list into a literal array, then joins it. With `GARDEN_ITEMS` unset, the displayed value is `root`; with `GARDEN_ITEMS='  sage | |mint  '`, it is `root/sage/mint`. These are unverified expectations, not runtime observations.

Near-miss (not part of the runnable config and no migration required): replacing the callback with `item => unknownTransform(item)` introduces an unknown call; it must not be assumed equivalent to the pure trimming callback.

## Header overlay

The config's separately bound `entries` array contains literal objects with strings derived from bounded fixture data; `headers()` spreads those entries into a response header rule. Expected response headers include `x-garden-joined: silver-meadow` and `x-garden-label: garden:open` with `GARDEN_MOOD` unset, or `garden:still` for a nonmatching value. These expectations have not been run.

Unsupported near-miss (documentation only, not active config): `const entries = unknownEntries();` cannot be assumed to contain the same data or be safe to evaluate. No migration is required for that case.
