const db = require("../db");
const mailer = require("../mailer");
const { wrap } = require("../wrap");
exports.index = async function (req, res) { res.json((await db.query("select * from articles")).rows); };
exports.create = wrap(async function (req, res) {
  await db.query("insert into articles(title) values ($1)", [req.body.title]);
  res.redirect("/articles");
});
exports.update = async (req, res) => { await save(req.params.id, req.body.title); res.end(); };
exports.destroy = async function (req, res) { await db.query("delete from articles where id = $1", [req.params.id]); res.end(); };
exports.share = function (req, res) { mailer.send(req.body.to); res.end(); };
async function save(id, title) { await db.query("update articles set title = $2 where id = $1", [id, title]); }
