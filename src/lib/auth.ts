import "server-only";
import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getPerson, storageReady } from "./store";
import { ISO } from "./dates";
import { EMOJIS, type Person, type Stop } from "./types";

const COOKIE = "wbm_session";
const onVercel = !!process.env.VERCEL;

const SECRET = process.env.SESSION_SECRET || (onVercel ? "" : "dev-only-secret");

/** The code inside the share link. Without it (or your own entry's cookie) the map stays locked. */
export const INVITE_KEY = process.env.INVITE_KEY || "";

export function configError(): string | null {
  if (!storageReady) return "Storage isn't connected yet: add Upstash Redis to the Vercel project.";
  if (!SECRET) return "Server is missing SESSION_SECRET.";
  if (onVercel && !INVITE_KEY) return "Server is missing INVITE_KEY.";
  return null;
}

const hmac = (v: string) => crypto.createHmac("sha256", SECRET).update(v).digest("base64url");

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** Proves "this entry is mine". Lives in a cookie, and in the private edit link. */
export const editToken = (id: string) => `${id}.${hmac(id)}`;

export function setSession(res: NextResponse, id: string) {
  res.cookies.set(COOKIE, editToken(id), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 180,
  });
  return res;
}

export function clearSession(res: NextResponse) {
  res.cookies.delete(COOKIE);
  return res;
}

export async function personFromToken(raw: unknown): Promise<Person | null> {
  if (!SECRET || typeof raw !== "string") return null;
  const dot = raw.lastIndexOf(".");
  if (dot < 1) return null;
  const id = raw.slice(0, dot);
  return safeEqual(raw.slice(dot + 1), hmac(id)) ? getPerson(id) : null;
}

export const currentUser = (req: NextRequest) => personFromToken(req.cookies.get(COOKIE)?.value);

/** Local dev runs unlocked when no INVITE_KEY is set; configError() stops that from happening on Vercel. */
export const hasInvite = (req: NextRequest) =>
  !INVITE_KEY || safeEqual(req.headers.get("x-map-key") ?? "", INVITE_KEY);

const plain = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, ""); // ignores capitals, spaces and dashes
const PIN = plain(process.env.MAP_PIN || "");

/** Off unless MAP_PIN is set. */
export const pinMatches = (pin: unknown) => !!PIN && typeof pin === "string" && safeEqual(plain(pin), PIN);

/** Tells visitors apart for the guess limit without storing their address. */
export const anonymousId = (req: NextRequest) =>
  hmac(req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for") ?? "unknown").slice(0, 16);

export const locked = () => fail("This map is private", 403);

export const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

export const cleanName = (v: unknown) =>
  typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 40) : "";

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = (v: unknown, lo: number, hi: number) =>
  typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : null;

export function cleanEmoji(v: unknown, fallback: string) {
  return typeof v === "string" && EMOJIS.includes(v) ? v : fallback;
}

export function cleanStops(v: unknown): Stop[] | null {
  if (!Array.isArray(v) || v.length > 20) return null;
  const out: Stop[] = [];
  for (const s of v) {
    if (!s || typeof s !== "object") return null;
    const o = s as Record<string, unknown>;
    const lat = num(o.lat, -90, 90);
    const lng = num(o.lng, -180, 180);
    const start = str(o.start, 10);
    const end = str(o.end, 10);
    const place = str(o.place, 80);
    if (lat === null || lng === null || !place || !ISO.test(start) || !ISO.test(end) || start > end) return null;
    out.push({
      id: str(o.id, 40) || crypto.randomUUID(),
      place,
      country: /^[A-Z]{2}$/.test(str(o.country, 2)) ? str(o.country, 2) : undefined,
      region: str(o.region, 120),
      lat,
      lng,
      start,
      end,
      note: str(o.note, 140) || undefined,
    });
  }
  return out.sort((a, b) => a.start.localeCompare(b.start));
}
