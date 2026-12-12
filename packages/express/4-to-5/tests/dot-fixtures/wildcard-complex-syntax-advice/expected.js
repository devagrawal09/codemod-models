import express from 'express';
const app = express();
app.route(/* TODO(express-5): Name each legacy wildcard and review req.params: named wildcard values are arrays. */ '/static/*.json').get(handle);
