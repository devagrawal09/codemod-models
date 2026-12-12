import f from 'node-fetch';
const globalThis = {};
const get = url => f(url).then(res => res.text());
const other = require('isomorphic-fetch');
