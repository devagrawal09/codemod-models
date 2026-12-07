import libDefault from "superagent";
import * as lib from "superagent";

export async function use(a: any, b: any, c: any) {
  libDefault(a, b, c);
  lib.get(a, b, c);
  lib.post(a, b, c);
  lib.put(a, b, c);
  lib.patch(a, b, c);
  lib.del(a, b, c);
  lib.delete(a, b, c);
  lib.head(a, b, c);
  lib.options(a, b, c);
  const v9_0 = lib.agent(a);
  v9_0.get(a, b, c);
  const v10_0 = lib.agent(a);
  v10_0.post(a, b, c);
  const v11_0 = lib.agent(a);
  v11_0.put(a, b, c);
  const v12_0 = lib.agent(a);
  v12_0.patch(a, b, c);
  const v13_0 = lib.agent(a);
  v13_0.del(a, b, c);
  const v14_0 = lib.agent(a);
  v14_0.delete(a, b, c);
  const v15_0 = lib.agent(a);
  v15_0.head(a, b, c);
  const v16_0 = lib.agent(a);
  v16_0.options(a, b, c);
  new lib.Request(a, b, c);
}
