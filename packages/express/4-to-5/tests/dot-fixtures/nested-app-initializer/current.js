const express = require('express');
prepare().then(() => {
  const server = express();
  server.all('/{*splat}', (req, res) => res.sendStatus(404));
});
