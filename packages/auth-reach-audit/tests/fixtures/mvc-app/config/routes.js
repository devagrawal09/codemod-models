const users = require("../app/controllers/users");
const articles = require("../app/controllers/articles");
const auth = require("../app/middleware/auth");
const articleAuth = [auth.requiresLogin, auth.article.hasAuthorization];
module.exports = function (app, passport) {
  app.get("/login", users.login);
  app.post("/users", users.create);
  app.post("/users/session", passport.authenticate("local", { failureRedirect: "/login" }), users.session);
  app.get("/articles", articles.index);
  app.post("/articles", auth.requiresLogin, articles.create);
  app.put("/articles/:id", articleAuth, articles.update);
  app.delete("/articles/:id", articleAuth, articles.destroy);
  app.post("/articles/:id/share", articles.share);
};
