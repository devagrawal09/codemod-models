import express from 'express';
const app = express();
app.all(/* TODO(express-5): Use '/{*splat}' for '*' or '/*' to include '/'; '/*splat' excludes '/'. Name each legacy wildcard and review req.params: named wildcard values are arrays. */ '*', handle);
app.get(/* TODO(express-5): Use '/{*splat}' for '*' or '/*' to include '/'; '/*splat' excludes '/'. Name each legacy wildcard and review req.params: named wildcard values are arrays. */ "/*", handle);
app.use(/* TODO(express-5): For a trailing unnamed wildcard, e.g. '/files/*', use '/files/{*splat}' to include '/files/'; use '/files{/*splat}' to also include '/files'. Name each legacy wildcard and review req.params: named wildcard values are arrays. */ '/files/*', handle);
