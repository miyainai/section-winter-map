"use client";

import type { Person } from "@/lib/types";
import { EMOJIS } from "@/lib/types";

export const SECTION = process.env.NEXT_PUBLIC_SECTION_NAME || "Section C";

export function Avatar({ p, size = 36 }: { p: Pick<Person, "emoji" | "color">; size?: number }) {
  return (
    <span className="avatar" style={{ background: p.color, width: size, height: size, fontSize: size * 0.55 }}>
      {p.emoji}
    </span>
  );
}

export function EmojiGrid({ value, onPick }: { value: string; onPick: (e: string) => void }) {
  return (
    <div className="mt-3 grid grid-cols-8 gap-1">
      {EMOJIS.map((e) => (
        <button
          key={e}
          type="button"
          className={`aspect-square rounded-xl text-2xl ${value === e ? "bg-berry-soft ring-2 ring-berry" : ""}`}
          onClick={() => onPick(e)}
          aria-label={`Choose ${e}`}
        >
          {e}
        </button>
      ))}
    </div>
  );
}

/** Phone share sheet when there is one, clipboard otherwise. Returns what happened. */
export async function shareOrCopy(data: { text?: string; url?: string }): Promise<"shared" | "copied" | "failed"> {
  if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share(data);
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "shared";
    }
  }
  try {
    await navigator.clipboard.writeText([data.text, data.url].filter(Boolean).join(" "));
    return "copied";
  } catch {
    return "failed";
  }
}

export function Snow({ count = 14 }: { count?: number }) {
  return (
    <div className="snow" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <i
          key={i}
          style={{
            left: `${(i * 97) % 100}%`,
            fontSize: 8 + ((i * 7) % 10),
            animationDuration: `${4 + ((i * 13) % 6)}s`,
            animationDelay: `${(i * 0.7) % 5}s`,
          }}
        >
          ❄
        </i>
      ))}
    </div>
  );
}

const KEY = "wbm:key";
let mapKey = "";

/** The share link's code: from the address bar if it's there, otherwise what this browser remembers. */
export function readMapKey() {
  const fromLink = window.location.hash.match(/^#k=([\w-]+)$/)?.[1];
  try {
    mapKey = fromLink ?? mapKey ?? "";
    if (!mapKey) mapKey = localStorage.getItem(KEY) ?? "";
  } catch {} // private browsing: the link itself still works
}

/** Remember the code, and keep it in the address bar so copying the address always gives a working link. */
export function keepMapKey(key: string) {
  mapKey = key;
  if (!key) return;
  history.replaceState(null, "", `${window.location.pathname}#k=${key}`);
  try {
    localStorage.setItem(KEY, key);
  } catch {}
}

export const shareLink = () => `${window.location.origin}/${mapKey ? `#k=${mapKey}` : ""}`;

export async function api<T>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init?.json !== undefined && { "Content-Type": "application/json" }),
      ...(mapKey && { "x-map-key": mapKey }),
    },
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || "Something went wrong"), { status: res.status });
  return data as T;
}
