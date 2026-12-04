import libDefault from "better-sqlite3";
import * as lib from "better-sqlite3";

export async function use(a: any, b: any, c: any) {
  const v0_0 = libDefault(a);
  v0_0.prepare(a, b, c);
  const v1_0 = libDefault(a);
  v1_0.exec(a, b, c);
  const v2_0 = libDefault(a);
  v2_0.pragma(a, b, c);
  const v3_0 = libDefault(a);
  v3_0.explain(a, b, c);
  libDefault(a, b, c);
  const v5_0 = libDefault(a);
  v5_0.backup(a, b, c);
  const v6_0 = libDefault(a);
  v6_0.loadExtension(a, b, c);
}
