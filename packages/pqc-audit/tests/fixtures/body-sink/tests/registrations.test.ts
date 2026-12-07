import { JWT } from "../src/jwt";

declare function register(task: () => unknown): void;

register(() => {
  JWT.encode({ sub: "inline" });
});

function named() {
  return JWT.encode({ sub: "named" });
}
register(named);

const immediate = (() => {
  return JWT.encode({ sub: "immediate" });
})();

function handler(allowed: boolean) {
  if (!allowed) return;
  return JWT.encode({ sub: "guarded" });
}
handler(true);

// A named, thin delegate still gets a wrapper finding at a real invocation,
// even when it is also registered as a callback.
named();
