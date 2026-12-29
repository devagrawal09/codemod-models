# Slash ordering

Run `node check/probe.cjs` against a production server for this fixture. Next
redirects `/grove/` to `/grove` with 308 before middleware. Middleware then
redirects `/grove` to `/pond` with 307; `/pond` responds with 200. The migrated
app runs middleware on the first hop and returns 307 instead of 308. See
[GAPS.md](../../../GAPS.md) for this known difference.
