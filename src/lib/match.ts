import { dayList, daysBetween, overlap } from "./dates";
import type { Person, Stop } from "./types";

/** Within this distance two stops count as "the same city". */
export const SAME_KM = 50;
/** Within this distance it's a "day trip away". */
export const NEAR_KM = 300;

export function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export type Hangout = {
  person: Person;
  myStop: Stop;
  theirStop: Stop;
  start: string;
  end: string;
  kind: "same" | "near";
  distanceKm: number;
};

export function hangoutsFor(me: Person, people: Person[]): Hangout[] {
  const out: Hangout[] = [];
  for (const p of people) {
    if (p.id === me.id) continue;
    for (const mine of me.stops) {
      for (const theirs of p.stops) {
        const o = overlap(mine.start, mine.end, theirs.start, theirs.end);
        if (!o) continue;
        const d = km(mine, theirs);
        if (d > NEAR_KM) continue;
        out.push({
          person: p,
          myStop: mine,
          theirStop: theirs,
          start: o[0],
          end: o[1],
          kind: d <= SAME_KM ? "same" : "near",
          distanceKm: d,
        });
      }
    }
  }
  return out.sort((a, b) => a.start.localeCompare(b.start));
}

/** When you're zoomed out, places that would overlap on screen share one bubble (biggest place first). */
export function mergeNearby(places: Cluster[], radiusKm: number): Cluster[][] {
  const groups: Cluster[][] = [];
  for (const c of [...places].sort((a, b) => b.members.length - a.members.length)) {
    const g = groups.find((g) => km(g[0], c) <= radiusKm);
    if (g) g.push(c);
    else groups.push([c]);
  }
  return groups;
}

export type Presence = { person: Person; stop: Stop };

export type Cluster = { lat: number; lng: number; place: string; region: string; members: Presence[] };

/** Greedy proximity clustering so "Brooklyn" and "Manhattan" end up in one bubble. */
export function cluster(items: Presence[]): Cluster[] {
  const clusters: Cluster[] = [];
  for (const it of items) {
    const c = clusters.find((c) => km(c, it.stop) <= SAME_KM);
    if (c) c.members.push(it);
    else
      clusters.push({
        lat: it.stop.lat,
        lng: it.stop.lng,
        place: it.stop.place,
        region: it.stop.region,
        members: [it],
      });
  }
  return clusters;
}

export function whereOn(people: Person[], day: string): Presence[] {
  const out: Presence[] = [];
  for (const p of people) {
    // stops are sorted by start, so on a travel day this picks the place they're arriving in
    const s = p.stops.findLast((s) => s.start <= day && day <= s.end);
    if (s) out.push({ person: p, stop: s });
  }
  return out;
}

/** Drops stops that are already over. Only hides them: nothing is deleted. */
export function notOver(people: Person[], today: string): Person[] {
  return people.map((p) =>
    p.stops.some((s) => s.end < today) ? { ...p, stops: p.stops.filter((s) => s.end >= today) } : p,
  );
}

export function allStops(people: Person[]): Presence[] {
  return people.flatMap((p) => p.stops.map((stop) => ({ person: p, stop })));
}

export type Window = { start: string; end: string; people: Person[] };

/**
 * When to actually meet during one of my stops. Splits it into stretches where the same people are in town
 * and drops any stretch that's just a smaller version of another. E.g. I'm there 12–25, B 20–23, C 24–25
 * gives two windows: 20–23 with B, 24–25 with C. Biggest group first, then the longest.
 */
export function meetWindows(hangouts: Hangout[], from: string, max = 3): Window[] {
  const here = hangouts.filter((h) => h.kind === "same" && h.end >= from);
  if (!here.length) return [];
  const first = here.reduce((a, h) => (h.start < a ? h.start : a), here[0].start);
  const last = here.reduce((a, h) => (h.end > a ? h.end : a), here[0].end);

  const runs: Window[] = [];
  let prev = "";
  for (const day of dayList(first > from ? first : from, last)) {
    const people = [...new Map(here.filter((h) => h.start <= day && day <= h.end).map((h) => [h.person.id, h.person])).values()];
    const key = people.map((p) => p.id).sort().join();
    if (people.length && key === prev) runs[runs.length - 1].end = day;
    else if (people.length) runs.push({ start: day, end: day, people });
    prev = key;
  }
  const inside = (a: Window, b: Window) => a.people.every((p) => b.people.some((q) => q.id === p.id));
  return runs
    .filter((a) => !runs.some((b) => b.people.length > a.people.length && inside(a, b)))
    .sort((a, b) => b.people.length - a.people.length || daysBetween(b.start, b.end) - daysBetween(a.start, a.end) || a.start.localeCompare(b.start))
    .slice(0, max);
}
