import * as lib from "@opentelemetry/api";

export async function use(a: any, b: any, c: any) {
  lib.diag.error(a, b, c);
  lib.diag.warn(a, b, c);
  lib.diag.info(a, b, c);
  lib.diag.debug(a, b, c);
  lib.diag.verbose(a, b, c);
  const v5_0 = lib.diag.createComponentLogger(a);
  v5_0.error(a, b, c);
  const v6_0 = lib.diag.createComponentLogger(a);
  v6_0.warn(a, b, c);
  const v7_0 = lib.diag.createComponentLogger(a);
  v7_0.info(a, b, c);
  const v8_0 = lib.diag.createComponentLogger(a);
  v8_0.debug(a, b, c);
  const v9_0 = lib.diag.createComponentLogger(a);
  v9_0.verbose(a, b, c);
  const v10_0 = lib.logs.getLogger(a);
  v10_0.emit(a, b, c);
}
