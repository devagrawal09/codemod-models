import express from 'express';
const app = express();
app.get(/* TODO(express-5): Use '/{*splat}' for '*' or '/*' to include '/'; '/*splat' excludes '/'. For a trailing unnamed wildcard, e.g. '/files/*', use '/files/{*splat}' to include '/files/'; use '/files{/*splat}' to also include '/files'. Name each legacy wildcard and review req.params: named wildcard values are arrays. Review this string route for Express 5 path syntax. */ ['/ordinary', '*', '/assets/*', '/foo/*/:id?', '/already/*named'], handle);
