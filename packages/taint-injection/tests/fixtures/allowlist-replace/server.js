import express from "express";
import fs from "node:fs";
import path from "node:path";

const app = express();

app.get("/strict", (req, res) => {
  const name = String(req.query.name).replace(/[^a-z0-9_-]/gi, "");
  res.send(fs.readFileSync(path.join("/srv/notes", name), "utf8"));
});

app.get("/dotted", (req, res) => {
  const name = String(req.query.name).replace(/[^a-z0-9.]/gi, "_");
  res.send(fs.readFileSync(path.join("/srv/notes", name), "utf8"));
});

app.get("/dotted-suffix", (req, res) => {
  const name = String(req.query.name).replace(/[^a-z0-9.]/gi, "_");
  res.send(fs.readFileSync(path.join("/srv/notes", name + ".txt"), "utf8"));
});

app.get("/keeps-slash", (req, res) => {
  const name = String(req.query.name).replace(/[^a-z0-9/]/gi, "");
  res.send(fs.readFileSync(path.join("/srv/notes", name), "utf8"));
});

app.listen(3000);
