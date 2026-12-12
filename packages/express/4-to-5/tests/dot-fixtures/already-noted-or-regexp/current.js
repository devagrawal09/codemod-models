const express = require("express");
const app = express();
app.get(/* TODO(express-5): Review this string route for Express 5 path syntax. */ /^\/old\/(.*)\/?$/i, handle);
app.get(/^\/old\/(.*)$/, handle);
app.get('/ordinary/:id', handle);
