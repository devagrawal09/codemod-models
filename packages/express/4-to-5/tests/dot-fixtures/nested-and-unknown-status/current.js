const express = require("express");
const app = express();
app.get('/', (req, res) => {
  req.params.x ?? req.body?.x ?? req.query.x ?? req.params.z ?? req.body?.z ?? req.query.z;
  req.params.x ?? req.body?.x ?? req.query.x ?? res.sendStatus(200);
  res.sendStatus(299);
});
