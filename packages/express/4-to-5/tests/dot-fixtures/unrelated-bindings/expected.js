const app = createNotExpress();
app.del('/a*', (req, res) => res.send(404));
const req = service();
req.param('key');
