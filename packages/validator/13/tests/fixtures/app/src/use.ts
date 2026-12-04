import * as lib from "validator";

export async function use(a: any, b: any, c: any) {
  lib.toInt(a, b, c);
  lib.toFloat(a, b, c);
  lib.toBoolean(a, b, c);
  lib.toDate(a, b, c);
  lib.escape(a, b, c);
  lib.isInt(a, b, c);
  lib.isNumeric(a, b, c);
  lib.isDecimal(a, b, c);
  lib.isFloat(a, b, c);
  lib.isUUID(a, b, c);
  lib.isAlphanumeric(a, b, c);
  lib.isAlpha(a, b, c);
  lib.isHexadecimal(a, b, c);
  lib.isMongoId(a, b, c);
  lib.isBoolean(a, b, c);
  lib.isIn(a, b, c);
  lib.isULID(a, b, c);
  lib.isSlug(a, b, c);
  lib.isISO8601(a, b, c);
  lib.isDate(a, b, c);
  lib.trim(a, b, c);
  lib.ltrim(a, b, c);
  lib.rtrim(a, b, c);
  lib.normalizeEmail(a, b, c);
  lib.unescape(a, b, c);
  lib.stripLow(a, b, c);
  lib.blacklist(a, b, c);
}
