import express from 'express';
const app = express();
app.route('/static/*.json').get(handle);
