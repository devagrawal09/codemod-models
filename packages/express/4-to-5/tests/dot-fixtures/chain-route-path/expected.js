const express = require("express");
const app = express();
app.route(/* TODO(express-5): Review this string route for Express 5 path syntax. */ '/a[bc]').get((req, res) => res.end());
