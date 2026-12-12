import { Router as makeRouter } from "express";
const router = makeRouter();
router.post(/* TODO(express-5): Review this string route for Express 5 path syntax. */ '/:account(\\d+)', function (req: Request, response: Response) {
  consume(((request, fallback) => { const p = request.params, b = request.body, q = request.query; return p?.["account"] != null && ({}).hasOwnProperty.call(p, "account") ? p["account"] : (b?.["account"] ?? q?.["account"] ?? fallback); })(req, void 0));
  return response.sendStatus(201);
});
