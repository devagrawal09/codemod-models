import express from "express";
import multer from "multer";
import fs from "node:fs";

const app = express();
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, "/srv/backgrounds"),
  filename: (req, file, cb) => {
    const suffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const safeName = file.originalname.replace(/[^a-zA-Z0-9.]/g, "_");
    cb(null, suffix + "-" + safeName);
  },
});
const upload = multer({ storage });

app.post("/background", upload.single("image"), (req, res) => {
  if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
  res.json({ ok: true });
});

app.listen(3000);
