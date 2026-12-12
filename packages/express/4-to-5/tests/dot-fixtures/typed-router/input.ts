import { Router as makeRouter } from "express";
const router = makeRouter();
router.post('/:account(\\d+)', function (req: Request, response: Response) {
  consume(req.param("account"));
  return response.send(201);
});
