"use client";

import { useMemo, useState } from "react";
import type { Person, Stop } from "@/lib/types";
import { daysBetween, fmt, fmtRange } from "@/lib/dates";
import { hangoutsFor, meetWindows, type Hangout, type Window } from "@/lib/match";
import { shareOrCopy } from "./ui";

type Props = {
  me: Person | null;
  people: Person[];
  today: string;
  goTrip: () => void;
  onShow: (s: Stop) => void;
};

const first = (p: Person) => p.name.split(" ")[0];
const listNames = (names: string[]) =>
  names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];

const people = (n: number) => (n === 1 ? "1 classmate" : `${n} classmates`);

/** Everyone here during my stop, as bars on my dates. The chosen meet-up window is the shaded column. */
function Timeline({ stop, here, pick }: { stop: Stop; here: Hangout[]; pick?: Window }) {
  const total = daysBetween(stop.start, stop.end) + 1;
  const span = (start: string, end: string) => ({
    left: `${(daysBetween(stop.start, start) / total) * 100}%`,
    width: `${((daysBetween(start, end) + 1) / total) * 100}%`,
  });
  const rows = [...new Map(here.map((h) => [h.person.id, h.person])).values()];
  return (
    <div className="mt-4">
      <div className="mb-1 ml-24 flex justify-between text-xs text-ink-soft">
        <span>{fmt(stop.start)}</span>
        {stop.end !== stop.start && <span>{fmt(stop.end)}</span>}
      </div>
      <div className="relative">
        <div className="absolute inset-y-0 right-0 left-24">
          {pick && <div className="absolute inset-y-0 rounded-xl bg-berry-soft transition-all duration-300" style={span(pick.start, pick.end)} />}
        </div>
        <ul className="relative">
          {rows.map((p) => {
            const on = pick?.people.some((q) => q.id === p.id);
            return (
              <li key={p.id} className="flex h-11 items-center">
                <span className="w-24 shrink-0 truncate pr-2 text-sm font-bold">{p.emoji} {first(p)}</span>
                <span className="relative h-7 flex-1">
                  {here.filter((h) => h.person.id === p.id).map((h) => (
                    <span
                      key={h.theirStop.id}
                      className={`grow-bar absolute inset-y-0 flex items-center overflow-hidden rounded-full px-2 text-xs font-bold whitespace-nowrap transition-colors ${on ? "bg-berry text-white" : "bg-line text-ink-soft"}`}
                      style={span(h.start, h.end)}
                      title={`${p.name}: ${fmtRange(h.start, h.end)}`}
                    >
                      {(daysBetween(h.start, h.end) + 1) / total > 0.45 && fmtRange(h.start, h.end)}
                    </span>
                  ))}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function StopCard({ stop, hangouts, today, onShow }: { stop: Stop; hangouts: Hangout[]; today: string; onShow: (s: Stop) => void }) {
  const [copied, setCopied] = useState(false);
  const [chosen, setChosen] = useState(0);
  const here = hangouts.filter((h) => h.kind === "same");
  const near = hangouts.filter((h) => h.kind === "near");
  const windows = meetWindows(hangouts, today);
  const pick = windows[chosen] ?? windows[0];

  return (
    <section className="card">
      <button className="flex w-full items-start justify-between gap-2 text-left" onClick={() => onShow(stop)}>
        <span>
          <span className="h-display block text-xl font-semibold">{stop.place}</span>
          <span className="text-sm text-ink-soft">You&apos;re here {fmtRange(stop.start, stop.end)}</span>
        </span>
        <span className="text-2xl" aria-label="Show on map">🗺️</span>
      </button>

      {here.length === 0 && <p className="mt-2 text-ink-soft">No one else here on your dates yet.</p>}

      {pick && (
        <>
          <h3 className="label mt-4">{windows.length > 1 ? "Best times to meet" : "Best time to meet"}</h3>
          <div className="space-y-2">
            {windows.map((w) => (
              <button
                key={w.start}
                onClick={() => setChosen(windows.indexOf(w))}
                aria-pressed={w === pick}
                className={`flex w-full items-center gap-2 rounded-2xl border px-3 py-2.5 text-left transition ${w === pick ? "border-berry bg-berry-soft" : "border-line"}`}
              >
                <span className="shrink-0 font-bold">{fmtRange(w.start, w.end)}</span>
                <span className="min-w-0 flex-1 truncate text-sm text-ink-soft">
                  with {w.people.length > 2 ? people(w.people.length) : listNames(w.people.map(first))}
                </span>
                <span className="shrink-0">{w.people.slice(0, 4).map((p) => p.emoji).join("")}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {here.length > 0 && <Timeline stop={stop} here={here} pick={pick} />}

      {pick && (
        <button
          className="btn-primary mt-4 w-full py-3"
          onClick={async () => {
            const text = `Hi ${listNames(pick.people.map(first))}! We'll all be in ${stop.place} ${fmtRange(pick.start, pick.end)}. Want to meet up? 🎉`.replace(
              "We'll all",
              pick.people.length > 1 ? "We'll all" : "We'll both",
            );
            if ((await shareOrCopy({ text })) !== "copied") return;
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          }}
        >
          {copied
            ? "Copied. Paste it in a chat!"
            : `Text ${pick.people.length > 2 ? `all ${pick.people.length}` : listNames(pick.people.map(first))} about ${fmtRange(pick.start, pick.end)}`}
        </button>
      )}

      {near.length > 0 && (
        <details className="mt-4 text-sm">
          <summary className="min-h-10 cursor-pointer py-2 font-bold">
            {people(new Set(near.map((h) => h.person.id)).size)} a day trip away
          </summary>
          <ul className="space-y-2">
            {near.map((h) => (
              <li key={h.theirStop.id}>
                {h.person.emoji} <b>{h.person.name}</b> in {h.theirStop.place}, {fmtRange(h.start, h.end)} ({Math.round(h.distanceKm)} km)
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

export default function WithMe({ me, people, today, goTrip, onShow }: Props) {
  const hangouts = useMemo(() => (me ? hangoutsFor(me, people).filter((h) => h.end >= today) : []), [me, people, today]);

  if (!me?.stops.some((s) => s.end >= today))
    return (
      <div className="card space-y-3 text-center">
        <p className="h-display text-xl font-semibold">Who&apos;s where you are?</p>
        <p className="text-ink-soft">Add your trip and you&apos;ll see which classmates are in the same city on the same days.</p>
        <button className="btn-primary px-6 py-3" onClick={goTrip}>Add where I&apos;ll be</button>
      </div>
    );

  return (
    <div className="space-y-4">
      {/* trips that are over drop off the list */}
      {me.stops.filter((s) => s.end >= today).map((s) => (
        <StopCard key={s.id} stop={s} today={today} hangouts={hangouts.filter((h) => h.myStop.id === s.id)} onShow={onShow} />
      ))}
    </div>
  );
}
