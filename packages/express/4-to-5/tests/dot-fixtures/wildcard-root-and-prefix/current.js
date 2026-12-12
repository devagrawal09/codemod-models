import express from 'express';
const app = express();
app.all(/^(.*)\/?$/i, handle);
app.get(/^\/(.*)\/?$/i, handle);
app.use(/^\/files\/(.*)\/?(?=\/|$)/i, handle);
