import fs from "node:fs";

const cache = new Map<string, unknown>();

async function readUser(id: string) {
  return JSON.parse(await fs.promises.readFile(`users/${id}.json`, "utf8"));
}

async function isFile(p: string) {
  return (await fs.promises.stat(p)).isFile();
}

function sendWelcome(email: string) {
  console.log(email);
}

export async function welcome(id: string) {
  sendWelcome((await readUser(id)).email);
  cache.set(id, await readUser(id));
  return await isFile(`users/${id}.json`);
}

await welcome("1");
