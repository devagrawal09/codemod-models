const express = require("express");
const app = express();
app.get('/id/:id', (req, res) => {
  res = wrapResponse(res);
  req = wrapRequest(req);
  consume(req.param('id'));
  res.send(204);
});
