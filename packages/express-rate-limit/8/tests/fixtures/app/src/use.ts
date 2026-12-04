import libDefault from "express-rate-limit";
import * as lib from "express-rate-limit";

export async function use(a: any, b: any, c: any) {
  lib.rateLimit(a, b, c);
  libDefault(a, b, c);
}
