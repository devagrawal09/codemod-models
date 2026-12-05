import express from "express";
import multer from "multer";
import fs from "node:fs";

const app = express();
const upload = multer({ dest: "uploads/" });

app.post("/import", upload.single("theme"), async (req, res) => {
  const text = await fs.promises.readFile(req.file.path, "utf8");
  await fs.promises.unlink(req.file.path);
  res.json({ size: text.length });
});

app.listen(3000);
