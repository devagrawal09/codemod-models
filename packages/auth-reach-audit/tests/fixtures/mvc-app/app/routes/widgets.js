const router = require("express").Router();
const db = require("../db");
router.get("/", async (req, res) => res.json((await db.query("select * from widgets")).rows));
router.post("/", async (req, res) => { await db.query("insert into widgets(n) values ($1)", [req.body.n]); res.end(); });
module.exports = router;
