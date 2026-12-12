const url = require('node:url');
const café = 'café';
console.log(/* TODO(node-url-parse): Verify absolute URL or base and normalization before using new URL(). */ url.parse(café));
console.log(/* TODO(node-url-parse): Verify absolute URL or base and normalization before using new URL(). */ url.parse(café).path);
