const express = require("express");
const app = express();
app.get('/', (req, res) => {
  req.param('x', req.param('z'));
  req.param('x', res.send(200));
  res.send(299);
});
