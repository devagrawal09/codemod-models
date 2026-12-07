exports.requiresLogin = function (req, res, next) {
  if (req.isAuthenticated()) return next();
  res.redirect("/login");
};
exports.article = {
  hasAuthorization: function (req, res, next) {
    if (req.article.user.id != req.user.id) return res.redirect("/articles/" + req.article.id);
    next();
  },
};
