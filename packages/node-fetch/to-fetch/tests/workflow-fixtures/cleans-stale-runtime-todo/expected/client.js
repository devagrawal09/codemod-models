

module.exports = url => globalThis.fetch(url).then(r => r.json());
