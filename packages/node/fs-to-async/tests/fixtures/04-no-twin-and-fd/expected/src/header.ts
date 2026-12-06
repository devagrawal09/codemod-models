import fs from "node:fs";

export async function readHeader(p: string) {
  if (!fs.existsSync(p)) return null;
  const fd = fs.openSync(p, "r");
  const buf = Buffer.alloc(4);
  fs.readSync(fd, buf, 0, 4, 0);
  fs.closeSync(fd);
  return buf;
}
