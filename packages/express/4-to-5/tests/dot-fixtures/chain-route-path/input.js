const express = require("express");
const app = express();
app.route('/a[bc]').get((req, res) => res.end());
