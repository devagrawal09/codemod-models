import * as lib from "tedious";

export async function use(a: any, b: any, c: any) {
  new lib.Request(a, b, c);
  const v1_0 = new lib.Connection(a);
  v1_0.execSql(a, b, c);
  const v2_0 = new lib.Connection(a);
  v2_0.execSqlBatch(a, b, c);
  const v3_0 = new lib.Connection(a);
  v3_0.callProcedure(a, b, c);
  const v4_0 = new lib.Connection(a);
  v4_0.execBulkLoad(a, b, c);
  const v5_0 = new lib.Connection(a);
  v5_0.prepare(a, b, c);
  const v6_0 = new lib.Connection(a);
  v6_0.execute(a, b, c);
}
