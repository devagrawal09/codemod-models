const express = require("express");
const passport = require("passport");
const app = express();
require("./config/express")(app, passport);
require("./config/routes")(app, passport);
app.use("/api/widgets", require("./app/routes/widgets"));
app.use("/api/admin", require("./app/middleware/auth").requiresLogin, require("./app/routes/admin"));
app.listen(3000);
module.exports = app;
