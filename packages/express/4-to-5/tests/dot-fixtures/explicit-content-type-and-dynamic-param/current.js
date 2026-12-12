const express = require("express");
const app = express();
app.get('/:id', (req, res) => {
  res.type('json');
  res.sendStatus(200);
  res.status(200).sendStatus(12);
  req.params[key] ?? req.body?.[key] ?? req.query[key];
  req.param(...args);
});
