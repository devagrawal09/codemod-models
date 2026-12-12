const express = require("express");
const app = express();
app.del('/user/:id', (req, res) => res.send(204));
