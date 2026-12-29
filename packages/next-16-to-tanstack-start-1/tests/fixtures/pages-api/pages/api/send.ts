import { Readable } from "node:stream";
import type { NextApiRequest, NextApiResponse } from "next";

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  switch (req.query.kind) {
    case "buffer":
      return res.send(Buffer.from("bytes"));
    case "number":
      return res.send(42);
    case "stream":
      return res.send(Readable.from(["piped ", "stream"]));
    case "empty":
      return res.status(204).send("ignored");
    default:
      return res.send({ hello: "world" });
  }
}
