import express from "express";
import multer from "multer";
import fs from "node:fs";
import path from "node:path";

const app = express();
const upload = multer({ storage: multer.memoryStorage(), preservePath: true });

app.post("/save", upload.single("file"), (req, res) => {
  fs.writeFileSync(path.join("/srv/files", req.file.originalname), req.file.buffer);
  res.json({ ok: true });
});

app.listen(3000);
