import express from "express";
import { issue } from "./tokens.js";

const app = express();
app.get("/token", (req, res) => {
  res.send(issue(req.signingKey, "ES256"));
});

export function issueForHarness(key, algorithm) {
  const token = issue(key, algorithm);
  return { token };
}
