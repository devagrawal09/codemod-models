import express from "express";
import { onlyInTest, shared } from "../src/tokens.js";

const fixtureApp = express();
fixtureApp.get("/fixture", (req, res) => {
  onlyInTest(req.signingKey);
  res.send(shared(req.signingKey));
});
