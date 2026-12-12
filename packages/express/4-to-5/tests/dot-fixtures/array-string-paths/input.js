const express = require("express");
const app = express();
app.get(['/file/:name?', '/resources/*', '/ordinary'], (req, res) => res.end());
