import express from 'express';
const app = express();
app.get(['/ordinary', '*', '/assets/*', '/foo/*/:id?', '/already/*named'], handle);
