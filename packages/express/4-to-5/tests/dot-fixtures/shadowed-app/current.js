const express = require("express");
const app = express();
function configure(app) { app.delete('/a{*splat}', (req, res) => res.sendStatus(404)); }
