const db = require("../db");
exports.login = function (req, res) { res.render("login"); };
exports.session = function (req, res) { res.redirect("/"); };
exports.create = async function (req, res) {
  await db.query("insert into users(email) values ($1)", [req.body.email]);
  res.redirect("/");
};
