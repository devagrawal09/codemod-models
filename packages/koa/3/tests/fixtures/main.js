import App from "koa";
import { default as ModernRouter } from "@koa/router";
import { receive } from "./handlers.js";
const LegacyRouter = require("koa-router");

const app = new App();
app.use(async (response, continueRequest) => {
  response.appKey = "application";
  await continueRequest();
  response.appLate = "too late";
});
app.use((context) => {
  const inherited = context.appKey;
  return context.appLate;
});

const legacy = new LegacyRouter();
function write(request, downstream) {
  request.crossFile = "legacy";
  return downstream();
}
const list = [write, receive];
legacy.get("/legacy", ...list);
legacy.get("/separate", receive);

const router = new ModernRouter();
function register(name, path, ...stack) {
  router.post(name, path, ...stack);
}
register("named", "/modern",
  (a, b) => {
    a.routeKey = "modern";
    return b();
  },
  (c) => c.routeKey,
);

router.get("/after-next", async (a, b) => {
  await b();
  a.late = "too late";
}, (c) => c.late);

router.get("/reverse", (a, b) => {
  const notYet = a.future;
  return b();
}, (c) => { c.future = "later middleware"; });

router.get("/overwrite",
  (a, b) => { a.key = "first"; return b(); },
  (a, b) => { a.key = "second"; return b(); },
  (a) => a.key,
);

router.get("/opaque",
  (a, b) => { a.hidden = "before opaque"; return b(); },
  externalMiddleware(),
  (a) => a.hidden,
);

router.get("/no-next",
  (a) => { a.noNext = "never forwarded"; },
  (a) => a.noNext,
);

router.get("/detached-next",
  (a, b) => { a.race = "not a stable proof"; b(); a.race = "can race"; },
  (a) => a.race,
);

{
  const router = { get() {} };
  const app = { use() {} };
  router.get("/lookalike", write, () => receive);
  app.use(write);
  app.use(receive);
}

{
  const require = () => class { get() {} };
  const FakeRouter = require("koa-router");
  const fake = new FakeRouter();
  fake.get("/fake-require", write, receive);
}

const patched = new ModernRouter();
patched.get = () => {};
patched.get("/replaced-method", write, receive);

function unused(ctx) { return ctx.crossFile; }
