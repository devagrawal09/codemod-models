const app = createNotExpress();
app.delete('/a{*splat}', (req, res) => res.sendStatus(404));
const req = service();
req.param('key');
