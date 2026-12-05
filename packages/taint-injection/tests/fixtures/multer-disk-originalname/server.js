import express from "express";
import multer from "multer";
import fs from "node:fs";

const app = express();
const storage = multer.diskStorage({
  destination: "uploads/",
  filename: (req, file, cb) => cb(null, file.originalname),
});
const upload = multer({ storage });

app.post("/upload", upload.single("doc"), (req, res) => {
  const text = fs.readFileSync(req.file.path, "utf8");
  res.json({ size: text.length });
});

app.listen(3000);
