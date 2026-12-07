import Router from "@koa/router";
type Context = { proof: string };
const r = new Router();
r.get("/typed", (first: Context, next: () => Promise<void>) => {
  first.proof = "typescript";
  return next();
}, (second: Context) => second.proof);
