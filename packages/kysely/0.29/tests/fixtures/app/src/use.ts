import * as lib from "kysely";

export async function use(a: any, b: any, c: any) {
  lib.sql.raw(a, b, c);
  lib.sql.lit(a, b, c);
  lib.sql.id(a, b, c);
  lib.sql.ref(a, b, c);
  lib.sql.table(a, b, c);
  const v5_0 = new lib.Kysely(a);
  v5_0.dynamic.ref(a, b, c);
  const v6_0 = new lib.Kysely(a);
  v6_0.dynamic.table(a, b, c);
  lib.sql(a, b, c);
  lib.sql.val(a, b, c);
  lib.sql.join(a, b, c);
  const v10_0 = new lib.Kysely(a);
  v10_0.insertInto(a, b, c);
  const v11_0 = new lib.Kysely(a);
  v11_0.updateTable(a, b, c);
  const v12_0 = new lib.Kysely(a);
  v12_0.replaceInto(a, b, c);
  const v13_0 = new lib.Kysely(a);
  v13_0.mergeInto(a, b, c);
  const v14_0 = new lib.Kysely(a);
  v14_0.deleteFrom(a, b, c);
  const v15_0 = new lib.Kysely(a);
  v15_0.selectFrom(a, b, c);
  const v16_0 = new lib.Kysely(a);
  v16_0.schema.dropTable(a, b, c);
}
