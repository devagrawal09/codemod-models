import * as lib from "@supabase/supabase-js";

export async function use(a: any, b: any, c: any) {
  const v0_0 = lib.createClient(a);
  const v0_1 = v0_0.from(a);
  v0_1.insert(a, b, c);
  const v1_0 = lib.createClient(a);
  const v1_1 = v1_0.from(a);
  v1_1.update(a, b, c);
  const v2_0 = lib.createClient(a);
  const v2_1 = v2_0.from(a);
  v2_1.upsert(a, b, c);
  const v3_0 = lib.createClient(a);
  const v3_1 = v3_0.from(a);
  v3_1.delete(a, b, c);
  const v4_0 = lib.createClient(a);
  const v4_1 = v4_0.from(a);
  v4_1.select(a, b, c);
  const v5_0 = lib.createClient(a);
  v5_0.rpc(a, b, c);
  const v6_0 = lib.createClient(a);
  const v6_1 = v6_0.storage.from(a);
  v6_1.upload(a, b, c);
  const v7_0 = lib.createClient(a);
  const v7_1 = v7_0.storage.from(a);
  v7_1.remove(a, b, c);
  const v8_0 = lib.createClient(a);
  v8_0.auth.admin.deleteUser(a, b, c);
  const v9_0 = lib.createClient(a);
  v9_0.auth.admin.createUser(a, b, c);
  const v10_0 = lib.createClient(a);
  v10_0.auth.admin.updateUserById(a, b, c);
  const v11_0 = lib.createClient(a);
  v11_0.auth.getUser(a, b, c);
  const v12_0 = lib.createClient(a);
  v12_0.auth.getClaims(a, b, c);
  const v13_0 = lib.createClient(a);
  v13_0.auth.getSession(a, b, c);
}
