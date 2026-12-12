const express = require('express');
prepare().then(() => {
  const server = express();
  server.all(/* TODO(express-5): Use '/{*splat}' for '*' or '/*' to include '/'; '/*splat' excludes '/'. Name each legacy wildcard and review req.params: named wildcard values are arrays. */ '*', (req, res) => res.sendStatus(404));
});
