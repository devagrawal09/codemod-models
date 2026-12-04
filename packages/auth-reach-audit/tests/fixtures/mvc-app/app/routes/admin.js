const express = require("express");
const router = express.Router();
const db = require("../db");
router.delete("/users/:id", async (req, res) => { await db.query("delete from users where id = $1", [req.params.id]); res.end(); });
module.exports = router;
