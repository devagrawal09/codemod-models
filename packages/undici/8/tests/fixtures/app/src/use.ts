import * as lib from "undici";

export async function use(a: any, b: any, c: any) {
  lib.request(a, b, c);
  lib.fetch(a, b, c);
  lib.stream(a, b, c);
  lib.pipeline(a, b, c);
  lib.connect(a, b, c);
  lib.upgrade(a, b, c);
  new lib.Client(a, b, c);
  new lib.Pool(a, b, c);
  new lib.BalancedPool(a, b, c);
  new lib.Request(a, b, c);
}
