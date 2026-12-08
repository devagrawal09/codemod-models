export function signRoute(ctx) { return ctx.signer.sign(ctx.key); }
export function signApp(context) { return context.signer.sign(context.key); }
export function ambiguous(ctx) { return ctx.signer.sign(ctx.key); }
export function unregistered(ctx) { return ctx.signer.sign(ctx.key); }
