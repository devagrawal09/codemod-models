const url = require('url');
const value = new url.URL('/a?topic=one+two#section', "http://codemod.invalid");
console.log(value.pathname, (value.searchParams.get("topic") ?? void 0), (value.searchParams.get("missing") ?? void 0), value.hash);
