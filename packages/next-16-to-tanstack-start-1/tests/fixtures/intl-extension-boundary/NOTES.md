# Intl extension boundary

A supported `next-intl` wrapper with a literal request-config path does not
change `pageExtensions`. Expect `middleware.ts`, not `middleware.check.ts`,
to run and return `x-orchard-middleware: ordinary`. The opaque wrapper in
`control/` can replace `pageExtensions` and must not be treated as transparent.
