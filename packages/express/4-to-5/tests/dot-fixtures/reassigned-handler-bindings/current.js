const express = require("express");
const app = express();
app.get('/id/:id', (req, res) => {
  res = wrapResponse(res);
  req = wrapRequest(req);
  consume(req.params.id ?? req.body?.id ?? req.query.id);
  res.sendStatus(204);
});
