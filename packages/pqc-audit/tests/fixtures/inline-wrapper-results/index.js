import { sign as encode } from "jsonwebtoken";

function sign(payload, key) {
  return encode(payload, key, { algorithm: "RS256" });
}

class Session {
  async issue(payload, key) {
    const signed = await (async () => {
      if (!payload) throw new TypeError("payload required");
      return sign(payload, key);
    })();
    if (payload.token) return signed;
    return { signed };
  }

  async direct(payload, key) {
    return await (async () =>
      encode(payload, key, { algorithm: "RS256" }))();
  }

  async dropped(payload, key) {
    await (async () => sign(payload, key))();
    return payload;
  }

  registered(register, payload, key) {
    return register(async () => sign(payload, key));
  }

  async unrelated(payload, key) {
    const signed = await (async () => sign(payload, key))();
    return () => signed;
  }
}

export async function app(register, payload, key) {
  const session = new Session();
  await session.issue(payload, key);
  await session.direct(payload, key);
  await session.dropped(payload, key);
  session.registered(register, payload, key);
  await session.unrelated(payload, key);
}
