const express = require("express");
const { issueToken } = require("./tokens");

const app = express();

app.get("/token", (req, res) => {
  res.send(issueToken(String(req.query.sub)));
});

app.listen(3000);
