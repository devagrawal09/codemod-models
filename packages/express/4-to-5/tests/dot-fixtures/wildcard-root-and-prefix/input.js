import express from 'express';
const app = express();
app.all('*', handle);
app.get("/*", handle);
app.use('/files/*', handle);
