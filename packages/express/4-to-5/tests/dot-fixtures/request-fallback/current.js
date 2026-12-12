import express from 'express';
const server = express();
server.get('/user/:id', (request, response) => {
  response.json(request.params.id ?? request.body?.id ?? request.query.id ?? defaultId());
});
