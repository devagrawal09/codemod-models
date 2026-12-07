import express from "express";
import multer from "multer";
import Database from "better-sqlite3";

const app = express();
const db = new Database("app.db");
const upload = multer({ storage: multer.memoryStorage() });

app.post("/restore", upload.single("dump"), (req, res) => {
  const script = req.file.buffer.toString("utf8");
  db.exec(script);
  res.json({ ok: true });
});

app.listen(3000);
