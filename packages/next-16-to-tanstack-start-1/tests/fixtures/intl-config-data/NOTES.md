# Data expressions in a wrapped config

An installed `next-intl` wrapper with a literal request-config path wraps a
config that uses string templates and immutable array expressions. Only
`middleware.ts` is active; `middleware.check.ts` is a decoy. Expect
`x-orchard-middleware: ordinary` and the page values `silver-meadow`,
`garden:open`, and `moss/pebble/fern`. Setting `GARDEN_MOOD=other` changes
the middle value to `garden:still`.
