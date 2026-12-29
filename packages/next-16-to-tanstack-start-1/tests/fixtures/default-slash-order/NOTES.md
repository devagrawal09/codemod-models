# Slash ordering

Synthetic Next.js 16.4.6 fixture: default slash policy, no `basePath`, and
middleware with distinct response headers. The probe checks status, Location
path and middleware header separately for each hop.

On a disposable copy, run `npm install --no-package-lock`, `npm run build`, then `npm run start -- --hostname 127.0.0.1 --port 4732`. In another terminal run `node check/probe.cjs`. `BASE_URL` may select a different loopback port. Repeat against migrated output, and stop only your own server process. Retain no dependencies, lockfiles, or build products.

Expected on both source and migrated builds:

| Request | Expected response |
|---|---|
| `/grove/` | 308 → `/grove`, no middleware header |
| `/grove` | 307 → `/pond`, `x-garden-middleware: redirected` |
| `/pond` | 200, `x-garden-middleware: passed` |
