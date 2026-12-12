const { URL: CodemodURL } = require('url');
console.log((new CodemodURL('/p?', "http://codemod.invalid").search || "?"), (new CodemodURL('/p#', "http://codemod.invalid").hash || "#"), (new CodemodURL('/p', "http://codemod.invalid").hash || null));
console.log(new CodemodURL('/p?', "http://codemod.invalid").search.slice(1), (new CodemodURL('/p', "http://codemod.invalid").search.slice(1) || null));
console.log(((codemodPathURL = new CodemodURL('/p?', "http://codemod.invalid")) => codemodPathURL.pathname + (codemodPathURL.search || "?"))());
