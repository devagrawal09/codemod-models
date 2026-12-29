# Request-time connection

The App Router handler awaits `connection()` before reading the current
request. A GET to `/api/pulse?marker=one` with `x-garden-shade: amber` returns
`{"marker":"one","shade":"amber"}`. Changing the query or header changes the
response. This checks request-time behavior, not Next.js prerendering.
