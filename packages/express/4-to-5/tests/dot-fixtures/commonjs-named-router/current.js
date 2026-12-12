const { Router: createRouter } = require('express');
const router = createRouter();
router.get('/data{/:name}', (req, res) => res.sendStatus(200));
