import Koa from "koa";
import Router from "@koa/router";
import { createSign } from "node:crypto";
import { signRoute, signApp, ambiguous } from "./handlers.js";

const routes = new Router();
function signingContext(incoming, next) {
  incoming.signer = createSign("SHA256");
  return next();
}
routes.post("/sign", signingContext, signRoute);
routes.get("/ambiguous", signingContext, ambiguous);
routes.get("/no-store", ambiguous);
routes.post("/order", async (ctx, next) => {
  await next();
  ctx.signer = createSign("SHA256");
}, (ctx) => ctx.signer.sign(ctx.key));

const app = new Koa();
app.use(signingContext);
app.use(signApp);

const router = { post() {} };
router.post("/lookalike", signingContext, (ctx) => ctx.signer.sign(ctx.key));
