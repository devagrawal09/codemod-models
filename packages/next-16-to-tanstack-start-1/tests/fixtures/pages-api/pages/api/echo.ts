import type { NextApiRequest, NextApiResponse } from "next";

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Set-Cookie", ["a=1; Path=/", "b=2; Path=/; HttpOnly"]);
  res.setHeader("x-handler", "echo");
  res.status(201).json({ method: req.method, url: req.url, query: req.query, cookies: req.cookies, body: req.body ?? null, preview: req.preview ?? null });
}
