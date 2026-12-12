const express = require("express");
const app = express();
app.get('/hello', (req, res) => {
  function save(res) { res.send(404); }
  req.param?.('name');
  res.send?.(204);
});
