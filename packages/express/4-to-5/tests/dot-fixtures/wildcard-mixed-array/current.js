import express from 'express';
const app = express();
app.get(['/ordinary', /^(.*)\/?$/i, /^\/assets\/(.*)\/?$/i, /^\/foo\/(.*)(?:\/(?<id>[^\/]+?))?\/?$/i, /^\/already\/(.*)named\/?$/i], handle);
