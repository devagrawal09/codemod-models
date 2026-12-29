import type { NextApiRequest, NextApiResponse } from "next";

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.query.to === "default") res.redirect("/api/echo");
  else res.redirect(308, "/api/echo");
}
