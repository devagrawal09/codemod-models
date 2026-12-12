const express = require("express");
const app = express();
app.get('/hello', (req, res) => {
  function save(res) { res.send(404); }
  req.params.name ?? req.body?.name ?? req.query.name;
  res.sendStatus(204);
});
