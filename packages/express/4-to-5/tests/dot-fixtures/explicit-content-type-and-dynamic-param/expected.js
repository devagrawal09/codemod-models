const express = require("express");
const app = express();
app.get('/:id', (req, res) => {
  res.type('json');
  res.send(200);
  res.status(200).send(12);
  req.param(key);
  req.param(...args);
});
