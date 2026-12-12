import express from 'express';
const server = express();
server.get('/user/:id', (request, response) => {
  response.json(request.param('id', defaultId()));
});
