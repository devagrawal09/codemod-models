import type { NextApiRequest, NextApiResponse } from "next";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Three chunks 400ms apart: a client sees the first one well before the last.
export default async function handler(_req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Set-Cookie", "streamed=1; Path=/");
  res.statusCode = 202;
  for (const chunk of ["one\n", "two\n", "three\n"]) {
    res.write(chunk);
    await wait(400);
  }
  res.end();
}
