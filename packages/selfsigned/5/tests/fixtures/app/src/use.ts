import selfsigned from "selfsigned";
import * as lib from "selfsigned";
import { generate as makeCert } from "selfsigned";

export async function use(a: any, b: any, c: any) {
  lib.generate(a, b, c);
  await selfsigned.generate([{ name: "commonName", value: "localhost" }], { keyType: "ec", curve: "P-384", algorithm: "sha256" });
  await makeCert(a, { keySize: 4096 });
  await makeCert();
  const lookalike = { generate: (x: any) => x };
  lookalike.generate(a);
}
