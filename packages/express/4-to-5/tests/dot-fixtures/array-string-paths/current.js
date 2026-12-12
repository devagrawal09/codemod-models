const express = require("express");
const app = express();
app.get(['/file{/:name}', '/resources/{*splat}', '/ordinary'], (req, res) => res.end());
