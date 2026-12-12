const express = require("express");
const app = express();
app.route(/^\/a[bc]\/?$/i).get((req, res) => res.end());
