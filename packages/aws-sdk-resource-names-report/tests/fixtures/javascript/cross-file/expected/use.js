import {cloud as storage} from './client.js';
storage.listObjectsV2({Bucket:'cross-file-v2'}).promise();
