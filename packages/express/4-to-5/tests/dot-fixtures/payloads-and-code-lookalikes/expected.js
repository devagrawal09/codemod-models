const express = require("express");
const app = express();
app.get('/', (req, res) => {
  res.send({ code: 200 });
  res.send('200');
  res.send(200, data);
});
const text = "app.get('/old/*', handle)";
