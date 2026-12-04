import libDefault from "nodemailer";
import * as lib from "nodemailer";

export async function use(a: any, b: any, c: any) {
  const v0_0 = lib.createTransport(a);
  v0_0.sendMail(a, b, c);
  const v1_0 = libDefault.createTransport(a);
  v1_0.sendMail(a, b, c);
  lib.createTransport(a, b, c);
}
