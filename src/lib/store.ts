import "server-only";
import { Redis } from "@upstash/redis";
import { promises as fs } from "node:fs";
import path from "node:path";
import type { Person } from "./types";

/**
 * Storage: Upstash Redis on Vercel (env vars are added automatically when you
 * connect it from the Vercel Marketplace), a local JSON file in development.
 */
const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const redis = url && token ? new Redis({ url, token }) : null;

const KEY = "wbm:people";
const FILE = path.join(process.cwd(), ".data", "people.json");

/** On Vercel the disk is read-only, so refuse to pretend we saved anything. */
export const storageReady = !!redis || !process.env.VERCEL;

async function readFile(): Promise<Record<string, Person>> {
  try {
    return JSON.parse(await fs.readFile(FILE, "utf8"));
  } catch {
    return {};
  }
}

async function writeFile(data: Record<string, Person>) {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(data, null, 2));
}

export async function listPeople(): Promise<Person[]> {
  if (redis) {
    const all = (await redis.hgetall<Record<string, Person>>(KEY)) ?? {};
    return Object.values(all);
  }
  return Object.values(await readFile());
}

export async function getPerson(id: string): Promise<Person | null> {
  if (redis) return (await redis.hget<Person>(KEY, id)) ?? null;
  return (await readFile())[id] ?? null;
}

export async function savePerson(p: Person) {
  if (redis) {
    await redis.hset(KEY, { [p.id]: p });
    return;
  }
  const all = await readFile();
  all[p.id] = p;
  await writeFile(all);
}

export async function deletePerson(id: string) {
  if (redis) {
    await redis.hdel(KEY, id);
    return;
  }
  const all = await readFile();
  delete all[id];
  await writeFile(all);
}

const memTries = new Map<string, { n: number; until: number }>();

/** Adds one try to a counter that resets `seconds` after its first try, and returns the new count. */
export async function countTry(key: string, seconds: number): Promise<number> {
  if (redis) {
    const [, n] = await redis.multi().set(key, 0, { ex: seconds, nx: true }).incr(key).exec<[unknown, number]>();
    return n;
  }
  const cur = memTries.get(key);
  const next = cur && cur.until > Date.now() ? { ...cur, n: cur.n + 1 } : { n: 1, until: Date.now() + seconds * 1000 };
  memTries.set(key, next);
  return next.n;
}

export async function undoTry(key: string) {
  if (redis) await redis.decr(key);
  else {
    const cur = memTries.get(key);
    if (cur) cur.n--;
  }
}
