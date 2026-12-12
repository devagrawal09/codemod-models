#!/usr/bin/env node
'use strict';
// Évitez de changer ce commentaire.
const path = require('node:path');
module.exports = () => path.join(__dirname, "sample.txt");
