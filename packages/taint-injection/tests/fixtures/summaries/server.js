import express from "express";
import fs from "node:fs";
import path from "node:path";
import sanitize from "sanitize-filename";

const app = express();
const DIR = "/srv/themes";

/** The cleaner inside a helper. */
function cleanName(name) {
  return sanitize(name);
}

/** The cleaner two helpers deep. */
function outerClean(name) {
  return innerClean(name);
}
function innerClean(name) {
  const safe = sanitize(name);
  return safe;
}

/** The cleaner on one path only. */
function maybeClean(name, trusted) {
  if (trusted) return name;
  return sanitize(name);
}

/** A test that ends the function early, and no cleaner. */
function checkedName(name) {
  if (!/^[a-z0-9-]+\.html$/.test(name)) throw new Error("bad name");
  return name;
}

/** A recursive pair: every way out goes through the cleaner, but only through the cycle. */
function cycleA(name, depth) {
  return depth > 0 ? cycleB(name, depth - 1) : sanitize(name);
}
function cycleB(name, depth) {
  return cycleA(name, depth);
}

/** A helper that passes the value through untouched. */
function plain(name) {
  return name.trim();
}

app.get("/direct/:name", (req, res) => {
  res.send(fs.readFileSync(path.join(DIR, sanitize(req.params.name)), "utf8"));
});

app.get("/helper/:name", (req, res) => {
  res.send(fs.readFileSync(path.join(DIR, cleanName(req.params.name)), "utf8"));
});

app.get("/nested/:name", (req, res) => {
  res.send(fs.readFileSync(path.join(DIR, outerClean(req.params.name)), "utf8"));
});

app.get("/maybe/:name", (req, res) => {
  res.send(fs.readFileSync(path.join(DIR, maybeClean(req.params.name, req.query.trusted === "1")), "utf8"));
});

app.get("/checked/:name", (req, res) => {
  res.send(fs.readFileSync(path.join(DIR, checkedName(req.params.name)), "utf8"));
});

app.get("/cycle/:name", (req, res) => {
  res.send(fs.readFileSync(path.join(DIR, cycleA(req.params.name, 2)), "utf8"));
});

app.get("/plain/:name", (req, res) => {
  res.send(fs.readFileSync(path.join(DIR, plain(req.params.name)), "utf8"));
});

/** A sink inside a helper. */
function readTheme(name) {
  return fs.readFileSync(path.join(DIR, name), "utf8");
}

app.get("/wrapped/:name", (req, res) => {
  res.send(readTheme(req.params.name));
});

app.get("/wrapped-clean/:name", (req, res) => {
  res.send(readTheme(cleanName(req.params.name)));
});

app.listen(3000);
