import express from 'express';
const app = express();
app.route(/^\/static\/(.*)\.json\/?$/i).get(handle);
