import express from 'express';
const app = express();
app.get('/*splat', handle);
app.all('/{*catchAll}', handle);
app.use('/prefix/{*suffix}', handle);
app.get('/*"two words"', handle);
app.get(/.*/, handle);
