import * as lib from "neo4j-driver";

export async function use(a: any, b: any, c: any) {
  const v0_0 = lib.driver(a);
  v0_0.executeQuery(a, b, c);
  const v1_0 = lib.driver(a);
  const v1_1 = v1_0.session(a);
  v1_1.run(a, b, c);
  const v2_0 = lib.driver(a);
  const v2_1 = v2_0.rxSession(a);
  v2_1.run(a, b, c);
  const v3_0 = lib.driver(a);
  const v3_1 = v3_0.session(a);
  const v3_2 = v3_1.beginTransaction(a);
  v3_2.run(a, b, c);
}
