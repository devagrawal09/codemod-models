# Koa middleware context model

Model for `koa` application middleware (2.x/3.x) and verb registrations on
`koa-router` (14.x) and `@koa/router` (15.x). These APIs dispatch in registration
order: calling `next()` starts the next middleware with the same context.

In a semantic workflow step, `koa(language).chains(root)` returns ordered
handler slots per receiver and registration. `contextReads(chain)` returns
read sites, their registration, and the value proven to reach each site (or
`null` when no incoming store is proven). For example, `ctx.key = makeKey()`
before `return next()` can reach a downstream `request.key.sign()`, regardless
of the parameter names. A separate route does not inherit the store.

The model recognizes imported constructors (including unshadowed CommonJS
`require`), straight-line `app.use` calls, single verb registrations,
statically known spreads, and a local helper forwarding an unmodified rest
tuple to a verb. It projects direct stores of application-owned properties
before a proven continuation. Unknown handlers or effects stop propagation.
It does not infer route overlap, mounts, listener reachability, arbitrary
local router implementations, getters, dynamic stacks, or interleaved
asynchronous writes. A registered chain describes what flows if it runs,
not whether a request can reach it.
