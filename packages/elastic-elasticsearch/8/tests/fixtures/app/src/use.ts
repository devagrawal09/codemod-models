import * as lib from "@elastic/elasticsearch";

export async function use(a: any, b: any, c: any) {
  const v0_0 = new lib.Client(a);
  v0_0.sql.query(a, b, c);
  const v1_0 = new lib.Client(a);
  v1_0.esql.query(a, b, c);
  const v2_0 = new lib.Client(a);
  v2_0.index(a, b, c);
  const v3_0 = new lib.Client(a);
  v3_0.create(a, b, c);
  const v4_0 = new lib.Client(a);
  v4_0.update(a, b, c);
  const v5_0 = new lib.Client(a);
  v5_0.bulk(a, b, c);
  const v6_0 = new lib.Client(a);
  v6_0.updateByQuery(a, b, c);
  const v7_0 = new lib.Client(a);
  v7_0.reindex(a, b, c);
  const v8_0 = new lib.Client(a);
  v8_0.delete(a, b, c);
  const v9_0 = new lib.Client(a);
  v9_0.deleteByQuery(a, b, c);
  const v10_0 = new lib.Client(a);
  v10_0.indices.delete(a, b, c);
  const v11_0 = new lib.Client(a);
  v11_0.search(a, b, c);
  const v12_0 = new lib.Client(a);
  v12_0.get(a, b, c);
  const v13_0 = new lib.Client(a);
  v13_0.mget(a, b, c);
  const v14_0 = new lib.Client(a);
  v14_0.msearch(a, b, c);
  const v15_0 = new lib.Client(a);
  v15_0.count(a, b, c);
}
