const express = require('express');
prepare().then(() => {
  const server = express();
  server.all('*', (req, res) => res.send(404));
});
