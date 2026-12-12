const { Router: createRouter } = require('express');
const router = createRouter();
router.get(/* TODO(express-5): Review this string route for Express 5 path syntax. */ '/data/:name?', (req, res) => res.sendStatus(200));
