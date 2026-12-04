import pg, { Client, Pool, Query, escapeIdentifier } from "pg";
import type { PoolClient } from "pg";
import { query } from "./local.ts";

const pool = new Pool();

export async function byName(name: string) {
  return pool.query("select * from users where name = $1", [name]);
}

export async function config(name: string) {
  return pool.query({ text: "select * from users where name = $1", values: [name] });
}

export async function checkedOut(table: string) {
  const client = await pool.connect();
  try {
    return await client.query(`select * from ${escapeIdentifier(table)}`);
  } finally {
    client.release();
  }
}

export function submitted(client: PoolClient, text: string) {
  return client.query(new Query(text));
}

export async function typed(client: PoolClient, id: string) {
  return client.query("delete from users where id = $1", [id]);
}

export async function namespace() {
  const client = new pg.Client();
  await client.connect();
  return client.query("select 1");
}

export async function direct() {
  const client = new Client();
  return client.query("select 1");
}

export const lookalike = () => query("select 1");
