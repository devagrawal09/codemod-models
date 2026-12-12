const express = require("express");
const app = express();
function configure(app) { app.del('/a*', (req, res) => res.send(404)); }
