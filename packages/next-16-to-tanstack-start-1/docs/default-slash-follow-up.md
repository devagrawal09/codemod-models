# Default trailing-slash ordering

Eligible ordinary unmounted paths get a 308 before authored redirects and
proxy. The redirected request runs through policy normally. Public-file
dispatch and noncanonical paths have separate checks; `basePath` and
`skipTrailingSlashRedirect` change which slash rule applies.

The synthetic `tests/fixtures/default-slash-order` probe checks `/grove/`
(308 to `/grove`, no middleware header), `/grove` (proxy redirects to
`/pond`) and `/pond` (200). Inspect each hop without following redirects
implicitly. Keep separate tests for covered files and noncanonical paths.
