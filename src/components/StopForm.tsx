"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { COUNTRIES, POPULAR_COUNTRIES } from "@/lib/countries";
import { BREAK_END, BREAK_START, addDays } from "@/lib/dates";
import type { Stop } from "@/lib/types";

type City = [name: string, lat: number, lng: number, group?: string];
type CityFile = { popular: number[]; cities: City[] };

const cache = new Map<string, Promise<CityFile>>();
function loadCities(cc: string) {
  let p = cache.get(cc);
  if (!p) {
    p = fetch(`/cities/${cc}.json`).then((r) => {
      if (!r.ok) throw new Error("cities");
      return r.json();
    });
    p.catch(() => cache.delete(cc));
    cache.set(cc, p);
  }
  return p;
}

const flag = (cc: string) => String.fromCodePoint(...[...cc].map((c) => 127397 + c.charCodeAt(0)));
const countryName = new Map(COUNTRIES);
const MIN = addDays(BREAK_START, -7);
const MAX = addDays(BREAK_END, 7);

export default function StopForm({
  initial,
  submitLabel,
  children,
  onSave,
  onCancel,
}: {
  initial?: Stop;
  submitLabel: string;
  children?: ReactNode;
  onSave: (s: Stop) => Promise<void>;
  onCancel?: () => void;
}) {
  const [country, setCountry] = useState(initial?.country ?? "");
  const [file, setFile] = useState<{ cc: string; data: CityFile } | null>(null);
  const [picked, setPicked] = useState(""); // index into the city list
  const [start, setStart] = useState(initial?.start ?? "");
  const [end, setEnd] = useState(initial?.end ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!country) return;
    let stale = false;
    loadCities(country)
      .then((data) => {
        if (stale) return;
        setFile({ cc: country, data });
        // re-select the saved city when editing
        if (initial && initial.country === country) {
          const i = data.cities.findIndex((c) => c[0] === initial.place && c[1] === initial.lat && c[2] === initial.lng);
          if (i >= 0) setPicked(String(i));
        }
      })
      .catch(() => !stale && setErr("Couldn't load the cities. Check your connection and pick the country again."));
    return () => {
      stale = true;
    };
  }, [country, initial]);

  const data = file && file.cc === country ? file.data : null;

  const groups = useMemo(() => {
    if (!data) return [];
    const by = new Map<string, number[]>();
    data.cities.forEach((c, i) => {
      const g = c[3] ?? "All cities";
      by.set(g, [...(by.get(g) ?? []), i]);
    });
    return [...by].sort((a, b) => a[0].localeCompare(b[0]));
  }, [data]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const c = data?.cities[Number(picked)];
    if (!country) return setErr("Pick a country");
    if (!c || picked === "") return setErr("Pick a city");
    if (!start || !end) return setErr("Add your dates");
    if (start > end) return setErr("You leave before you arrive. Check the dates.");
    setErr("");
    setBusy(true);
    try {
      await onSave({
        id: initial?.id ?? "",
        place: c[0],
        country,
        region: [c[3], countryName.get(country)].filter(Boolean).join(", "),
        lat: c[1],
        lng: c[2],
        start,
        end,
        note: note.trim() || undefined,
      });
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="card space-y-4" onSubmit={submit} noValidate>
      {children}
      <div>
        <label className="label" htmlFor="country">Country</label>
        <select
          id="country"
          className="input"
          value={country}
          onChange={(e) => {
            setCountry(e.target.value);
            setPicked("");
            setErr("");
          }}
        >
          <option value="" disabled>Choose a country</option>
          {/* name before flag: typing to jump matches the start of the text */}
          <optgroup label="Popular">
            {POPULAR_COUNTRIES.map((cc) => (
              <option key={cc} value={cc}>{countryName.get(cc)} {flag(cc)}</option>
            ))}
          </optgroup>
          <optgroup label="All countries">
            {COUNTRIES.map(([cc, n]) => (
              <option key={cc} value={cc}>{n} {flag(cc)}</option>
            ))}
          </optgroup>
        </select>
      </div>
      <div>
        <label className="label" htmlFor="city">City</label>
        <select
          id="city"
          className="input"
          value={picked}
          disabled={!data}
          onChange={(e) => {
            setPicked(e.target.value);
            setErr("");
          }}
        >
          <option value="" disabled>
            {!country ? "Choose a country first" : data ? "Choose a city" : "Loading cities…"}
          </option>
          {data && data.popular.length > 1 && (
            <optgroup label="Popular">
              {/* separate values so each option stays unique */}
              {data.popular.filter((i) => String(i) !== picked).map((i) => (
                <option key={`p${i}`} value={i}>{data.cities[i][0]}</option>
              ))}
            </optgroup>
          )}
          {groups.map(([g, idx]) => (
            <optgroup key={g} label={g}>
              {idx.map((i) => (
                <option key={i} value={i}>{data!.cities[i][0]}</option>
              ))}
            </optgroup>
          ))}
        </select>
        <p className="mt-1 text-xs text-ink-soft">Somewhere small? Pick the closest city.</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="min-w-0">
          <label className="label" htmlFor="start">Arrive</label>
          <input
            id="start"
            type="date"
            className="input"
            min={MIN}
            max={MAX}
            value={start}
            onChange={(e) => {
              setStart(e.target.value);
              if (!end || end < e.target.value) setEnd(e.target.value);
            }}
          />
        </div>
        <div className="min-w-0">
          <label className="label" htmlFor="end">Leave</label>
          <input id="end" type="date" className="input" min={start || MIN} max={MAX} value={end} onChange={(e) => setEnd(e.target.value)} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="note">Note (optional)</label>
        <input id="note" className="input" maxLength={140} value={note} onChange={(e) => setNote(e.target.value)} placeholder="With family, free most nights" />
      </div>
      {err && <p role="alert" className="rounded-2xl bg-berry-soft px-3 py-2 text-sm">{err}</p>}
      <div className="flex gap-2">
        <button className="btn-primary flex-1 py-3" disabled={busy}>{busy ? "Saving…" : submitLabel}</button>
        {onCancel && <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
