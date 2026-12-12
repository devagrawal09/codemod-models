#!/usr/bin/env node
'use strict';
// Évitez de changer ce commentaire.
import { dirname as __cjsDirname } from "node:path";
import { fileURLToPath as __cjsFileURLToPath } from "node:url";
const __dirname = __cjsDirname(__cjsFileURLToPath(import.meta.url));
import path from 'node:path';
export default () => path.join(__dirname, "sample.txt");
