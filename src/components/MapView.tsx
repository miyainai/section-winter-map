"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import type { Person, Stop } from "@/lib/types";
import { allStops, cluster, km, mergeNearby, notOver, whereOn } from "@/lib/match";
import { daysBetween, fmtRange } from "@/lib/dates";

export type Focus = { points: [number, number][]; key: number };

type Props = {
  people: Person[];
  today: string;
  meId: string | null;
  day: string | null; // null = whole break
  focus: Focus | null;
};

const FLY_MS = 950;
/** Everyone starts the break on campus. */
export const CAMPUS = { lat: 42.366, lng: -71.122 };

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export default function MapView({ people: everyone, today, meId, day, focus }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const L = useRef<typeof Leaflet | null>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const markers = useRef(new Map<string, Leaflet.Marker>());
  const fitted = useRef(false);
  const [ready, setReady] = useState(false);
  const [zoom, setZoom] = useState(2);
  const people = useMemo(() => notOver(everyone, today), [everyone, today]);

  // init once
  useEffect(() => {
    let cancelled = false;
    const live = markers.current;
    (async () => {
      const mod = (await import("leaflet")).default;
      if (cancelled || !el.current) return;
      L.current = mod;
      const m = mod
        .map(el.current, { zoomControl: false, worldCopyJump: true, minZoom: 1, zoomSnap: 0.5 })
        .setView([25, 0], el.current.clientWidth < 700 ? 1 : 2);
      if (!mod.Browser.mobile) mod.control.zoom({ position: "topright" }).addTo(m); // phones pinch
      mod
        .tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
          maxZoom: 18,
        })
        .addTo(m);
      m.on("zoomend", () => setZoom(m.getZoom()));
      setZoom(m.getZoom());
      map.current = m;
      setReady(true);
    })();
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
      live.clear();
    };
  }, []);

  // pins: only touch the ones that changed, so nothing flickers and open popups stay open
  useEffect(() => {
    const lf = L.current;
    const m = map.current;
    if (!ready || !lf || !m) return;

    const places = cluster(day ? whereOn(people, day) : allStops(people));
    const kmPerPx = 40075 / (256 * 2 ** zoom);
    const bubbles = mergeNearby(places, kmPerPx * 46);
    const next = new Set<string>();

    bubbles.forEach((group, i) => {
      const members = group.flatMap((c) => c.members);
      const unique = [...new Map(members.map((x) => [x.person.id, x.person])).values()].sort(
        (a, b) => Number(b.id === meId) - Number(a.id === meId),
      );
      const hasMe = unique.some((p) => p.id === meId);
      const c = group[0];
      const label = unique.length === 1 ? `<span class="who">${esc(unique[0].name.split(" ")[0])}</span>` : `<span class="count">${unique.length}</span>`;
      const html = `<div class="bubble ${hasMe ? "me" : ""}" style="--i:${i % 12}"><span class="faces">${unique
        .slice(0, 4)
        .map((p, k) => `<span style="--k:${k}">${esc(p.emoji)}</span>`)
        .join("")}</span>${label}</div>`;

      let popup = "";
      if (group.length === 1) {
        // little bars on a shared axis, so "who's here when" reads at a glance
        const from = members.reduce((a, x) => (x.stop.start < a ? x.stop.start : a), members[0].stop.start);
        const to = members.reduce((a, x) => (x.stop.end > a ? x.stop.end : a), members[0].stop.end);
        const total = daysBetween(from, to) + 1;
        const bar = (s: Stop) =>
          members.length > 1
            ? `<i class="pop-bar"><i style="left:${(daysBetween(from, s.start) / total) * 100}%;width:${((daysBetween(s.start, s.end) + 1) / total) * 100}%"></i></i>`
            : "";
        const rows = members
          .slice()
          .sort((a, b) => a.stop.start.localeCompare(b.stop.start))
          .map(
            ({ person, stop }) => `<div class="pop-row"><span class="pop-face">${esc(person.emoji)}</span>
              <div class="pop-body"><b>${esc(person.name)}${person.id === meId ? " (you)" : ""}</b>
              <small>${fmtRange(stop.start, stop.end)}</small>${bar(stop)}
              ${stop.note ? `<small>“${esc(stop.note)}”</small>` : ""}</div></div>`,
          )
          .join("");
        popup = `<div class="pop-title">${esc(c.place)}</div>${rows}`;
      }

      const key = [c.lat, c.lng, unique.map((p) => p.id + p.emoji + p.name), hasMe, popup || group.map((g) => g.place)].join("|");
      next.add(key);
      if (markers.current.has(key)) return;

      const marker = lf.marker([c.lat, c.lng], {
        icon: lf.divIcon({ className: "bubble-anchor", html, iconSize: [0, 0], iconAnchor: [0, 6] }),
        zIndexOffset: hasMe ? 500 : unique.length * 10,
        title: group.length === 1 ? c.place : "Zoom in",
      });
      if (popup)
        marker.bindPopup(popup, {
          maxHeight: 260,
          offset: [0, -34],
          // keep popups clear of the banner and the day slider on phones
          autoPanPaddingTopLeft: [16, 80],
          autoPanPaddingBottomRight: [16, 150],
        });
      else
        marker.on("click", () =>
          m.flyToBounds(lf.latLngBounds(group.map((g) => [g.lat, g.lng])), {
            paddingTopLeft: [50, 90],
            paddingBottomRight: [50, 160],
            maxZoom: 9,
            duration: 0.9,
          }),
        );
      marker.addTo(m);
      markers.current.set(key, marker);
    });

    for (const [key, marker] of markers.current) {
      if (next.has(key)) continue;
      marker.remove();
      markers.current.delete(key);
    }

    if (!fitted.current) {
      const pts = allStops(people).map((x) => [x.stop.lat, x.stop.lng] as [number, number]);
      if (pts.length) {
        fitted.current = true;
        m.fitBounds(lf.latLngBounds(pts), { paddingTopLeft: [40, 90], paddingBottomRight: [40, 150], maxZoom: 4 });
      }
    }
  }, [ready, people, day, meId, zoom]);

  // on travel days, fly people from their last stop to the new one
  useEffect(() => {
    const lf = L.current;
    const m = map.current;
    if (!ready || !lf || !m || !day || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // uses finished stops too, so people take off from where they actually were
    const trips = everyone.flatMap((p) => {
      const i = p.stops.findIndex((s) => s.start === day);
      if (i < 0) return [];
      const from = p.stops[i - 1] ?? CAMPUS;
      const to = p.stops[i];
      return km(from, to) > 50 ? [{ p, from, to }] : [];
    });
    if (!trips.length) return;

    const flights = trips.map(({ p, from, to }) => {
      const lng2 = to.lng + (to.lng - from.lng > 180 ? -360 : to.lng - from.lng < -180 ? 360 : 0); // the short way round
      const path = lf.polyline([], { color: "#ff5d8f", weight: 3, dashArray: "2 8", lineCap: "round", interactive: false }).addTo(m);
      const flip = lng2 < from.lng ? "scaleX(-1)" : "";
      const plane = lf
        .marker([from.lat, from.lng], {
          interactive: false,
          zIndexOffset: 2000,
          icon: lf.divIcon({
            className: "bubble-anchor",
            html: `<div class="flyer">${esc(p.emoji)}<span style="transform:${flip}">✈️</span></div>`,
            iconSize: [0, 0],
          }),
        })
        .addTo(m);
      const lift = Math.min(18, Math.abs(lng2 - from.lng) * 0.18 + 2);
      return { from, to, lng2, path, plane, lift };
    });

    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - t0) / FLY_MS));
      const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      for (const f of flights) {
        const at: [number, number] = [
          f.from.lat + (f.to.lat - f.from.lat) * e + Math.sin(Math.PI * e) * f.lift,
          f.from.lng + (f.lng2 - f.from.lng) * e,
        ];
        f.plane.setLatLng(at);
        f.path.addLatLng(at);
      }
      if (t < 1) raf = requestAnimationFrame(step);
      else clear();
    };
    const clear = () => flights.forEach((f) => (f.plane.remove(), f.path.remove()));
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      clear();
    };
    // everyone is left out on purpose: a background refresh shouldn't replay flights
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, day]);

  // fly to focus
  useEffect(() => {
    const lf = L.current;
    const m = map.current;
    if (!ready || !lf || !m || !focus || focus.points.length === 0) return;
    if (focus.points.length === 1) m.flyTo(focus.points[0], 7, { duration: 1.4 });
    else
      m.flyToBounds(lf.latLngBounds(focus.points), {
        paddingTopLeft: [50, 90],
        paddingBottomRight: [50, 160],
        maxZoom: 5,
        duration: 0.8,
      });
  }, [ready, focus]);

  // Leaflet adds its own classes to the inner div, so React must never change that div's className
  return (
    <div className={`h-full w-full ${zoom >= 3.5 ? "show-names" : ""}`}>
      <div ref={el} className="isolate h-full w-full" />
    </div>
  );
}
