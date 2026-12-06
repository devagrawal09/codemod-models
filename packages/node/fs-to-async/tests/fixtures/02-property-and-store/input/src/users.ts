import fs from "node:fs";

const cache = new Map<string, unknown>();

function readUser(id: string) {
  return JSON.parse(fs.readFileSync(`users/${id}.json`, "utf8"));
}

function isFile(p: string) {
  return fs.statSync(p).isFile();
}

function sendWelcome(email: string) {
  console.log(email);
}

export function welcome(id: string) {
  sendWelcome(readUser(id).email);
  cache.set(id, readUser(id));
  return isFile(`users/${id}.json`);
}

welcome("1");
