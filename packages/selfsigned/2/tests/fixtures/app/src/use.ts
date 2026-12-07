import selfsigned from "selfsigned";
import * as lib from "selfsigned";
import { generate as makeCert } from "selfsigned";

export async function use(a: any, b: any, c: any) {
  lib.generate(a, b, c);
  selfsigned.generate([{ name: "commonName", value: "localhost" }], { keySize: 2048, algorithm: "sha256" });
  makeCert(a, { days: 30 }, b);
  makeCert();
  const lookalike = { generate: (x: any) => x };
  lookalike.generate(a);
}
