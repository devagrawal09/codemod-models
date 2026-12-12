import express from 'express';
const server = express();
server.get('/user/:id', (request, response) => {
  response.json(((request, fallback) => { const p = request.params, b = request.body, q = request.query; return p?.['id'] != null && ({}).hasOwnProperty.call(p, 'id') ? p['id'] : (b?.['id'] ?? q?.['id'] ?? fallback); })(request, defaultId()));
});
