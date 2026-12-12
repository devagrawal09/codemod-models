import { Router as makeRouter } from "express";
const router = makeRouter();
router.post(/^(?:\/(?<account>\d+))\/?$/i, function (req: Request, response: Response) {
  consume(req.params.account ?? req.body?.account ?? req.query.account);
  return response.sendStatus(201);
});
