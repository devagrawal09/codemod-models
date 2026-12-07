import express from "express";
import { shared } from "./tokens.js";

const app = express();
app.get("/", (req, res) => {
  res.send(shared(req.signingKey));
});
