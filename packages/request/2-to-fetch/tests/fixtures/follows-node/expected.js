
module.exports = {
  get: async () => await globalThis.fetch("http://127.0.0.1:37431/redirect", { method: "GET", headers: { "accept": "application/json" } }).then(async response => {
    const text = await response.text();
    let data;
    if (text.length) {
      try { data = globalThis.JSON.parse(text); } catch { data = text; }
    }
    if (!response.ok) {
      throw globalThis.Object.assign(new globalThis.Error(`HTTP ${response.status}`), {
        statusCode: response.status,
        error: data,
      });
    }
    return data;
  }),
  error: async () => await globalThis.fetch("http://127.0.0.1:37431/error", { method: "GET", headers: { "accept": "application/json" } }).then(async response => {
    const text = await response.text();
    let data;
    if (text.length) {
      try { data = globalThis.JSON.parse(text); } catch { data = text; }
    }
    if (!response.ok) {
      throw globalThis.Object.assign(new globalThis.Error(`HTTP ${response.status}`), {
        statusCode: response.status,
        error: data,
      });
    }
    return data;
  }),
  empty: async () => await globalThis.fetch("http://127.0.0.1:37431/empty", { method: "GET", headers: { "accept": "application/json" } }).then(async response => {
    const text = await response.text();
    let data;
    if (text.length) {
      try { data = globalThis.JSON.parse(text); } catch { data = text; }
    }
    if (!response.ok) {
      throw globalThis.Object.assign(new globalThis.Error(`HTTP ${response.status}`), {
        statusCode: response.status,
        error: data,
      });
    }
    return data;
  }),
  text: async () => await globalThis.fetch("http://127.0.0.1:37431/text", { method: "GET", headers: { "accept": "application/json" } }).then(async response => {
    const text = await response.text();
    let data;
    if (text.length) {
      try { data = globalThis.JSON.parse(text); } catch { data = text; }
    }
    if (!response.ok) {
      throw globalThis.Object.assign(new globalThis.Error(`HTTP ${response.status}`), {
        statusCode: response.status,
        error: data,
      });
    }
    return data;
  }),
  post: async () => await globalThis.fetch("http://127.0.0.1:37431/post", { method: "POST", headers: { "accept": "application/json", "content-type": "application/json" }, body: globalThis.JSON.stringify({ x: 1 }), redirect: "manual" }).then(async response => {
    const text = await response.text();
    let data;
    if (text.length) {
      try { data = globalThis.JSON.parse(text); } catch { data = text; }
    }
    if (!response.ok) {
      throw globalThis.Object.assign(new globalThis.Error(`HTTP ${response.status}`), {
        statusCode: response.status,
        error: data,
      });
    }
    return data;
  }),
  postRedirect: async () => await globalThis.fetch("http://127.0.0.1:37431/postRedirect", { method: "POST", headers: { "accept": "application/json", "content-type": "application/json" }, body: globalThis.JSON.stringify({ x: 1 }), redirect: "manual" }).then(async response => {
    const text = await response.text();
    let data;
    if (text.length) {
      try { data = globalThis.JSON.parse(text); } catch { data = text; }
    }
    if (!response.ok) {
      throw globalThis.Object.assign(new globalThis.Error(`HTTP ${response.status}`), {
        statusCode: response.status,
        error: data,
      });
    }
    return data;
  })
};
