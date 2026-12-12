
function lookup(accept, reject) {
  void ((pending, callback) => {
    void pending.then(
      body => { callback(null, void 0, body); },
      error => { callback(error, void 0, void 0); },
    ).catch(error => globalThis.queueMicrotask(() => { throw error; }));
  })(globalThis.fetch("http://127.0.0.1:37431/post", { method: "POST", headers: { "accept": "application/json", "content-type": "application/json" }, body: globalThis.JSON.stringify({ x: 1 }), redirect: "manual" }).then(async response => {
      const text = await response.text();
      let data;
      if (text.length) {
        try { data = globalThis.JSON.parse(text); } catch { data = text; }
      }
      return data;
    }), (err, _response, body) => {
    if (err) return reject(err);
    accept(body);
  });
}
module.exports = lookup;
