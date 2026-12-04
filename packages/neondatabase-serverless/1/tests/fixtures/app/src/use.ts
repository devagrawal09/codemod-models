import * as lib from "@neondatabase/serverless";

export async function use(a: any, b: any, c: any) {
  const v0_0 = lib.neon(a);
  v0_0.query(a, b, c);
  const v1_0 = lib.neon(a);
  v1_0.unsafe(a, b, c);
  const v2_0 = new lib.Pool(a);
  v2_0.query(a, b, c);
  const v3_0 = new lib.Client(a);
  v3_0.query(a, b, c);
  const v4_0 = new lib.Pool(a);
  const v4_1 = v4_0.connect(a);
  v4_1.query(a, b, c);
  const v5_0 = lib.neon(a);
  v5_0(a);
}
