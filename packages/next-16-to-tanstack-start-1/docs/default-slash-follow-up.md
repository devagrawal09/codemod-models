# Follow-up: default trailing-slash redirect ordering

Do not change these defaults without a separate review. The reverted change put a
308 before the proxy in apps that did not opt out. It matched the first response
from Next.js in these probes but moved five signed-off rows. The explicit
`skipTrailingSlashRedirect: true` support is independent and remains in place.

Measured on macOS with Next.js 16.2.0 and the existing built fixtures:

| Fixture and request | Reviewed Start behavior | Reverted candidate (`f5530125`) | Next.js |
|---|---|---|---|
| Public assets behind proxy: `/admin/` | 307 to `/login`; proxy first | 308 to `/admin`; no proxy on first hop | 308 to `/admin`; proxy on follow-up |
| Protected route: `/admin/` | 307 to `/login`; proxy first | 308 to `/admin`; no proxy on first hop | 308 to `/admin`, then proxy 307 to `/login` |
| Layout-only route: `/vault/` | 307; layout does not run | 308; layout does not run | 308 to `/vault`, then 404; no request-time layout runs |
| Params: `/header/one/%2E%2E` | 307; proxy sees `/header/` | 308 to `/header` before proxy, then 404 with proxy seeing `/header` | 308 to `/header` before proxy, then 404 with proxy seeing `/header` |
| Params: `/redirect/one/%2E%2E` | 307 to `/redirect`; proxy sees `/redirect/` | 308 to `/redirect` before proxy, then 404 with proxy seeing `/redirect` | 308 to `/redirect` before proxy, then 404 with proxy seeing `/redirect` |

Review the redirect and its follow-up together, including covered public files;
the first hop must not serve anything protected. Keep the existing matcher and
layout controls when comparing the new behavior.
