import express from 'express';
const app = express();
app.get(/^\/(.*)splat\/?$/i, handle);
app.all(/^\/{(.*)catchAll}\/?$/i, handle);
app.use(/^\/prefix\/{(.*)suffix}\/?(?=\/|$)/i, handle);
app.get(/^\/(.*)"two words"\/?$/i, handle);
app.get(/.*/, handle);
