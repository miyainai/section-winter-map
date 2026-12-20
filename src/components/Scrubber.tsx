"use client";

import { useEffect, useMemo, useState } from "react";
import type { Person } from "@/lib/types";
import { BREAK_START, addDays, daysLeft, fmt } from "@/lib/dates";
import { cluster, whereOn } from "@/lib/match";

type Props = {
  /** Trips that aren't over yet. */
  people: Person[];
  today: string;
  day: string | null;
  setDay: (d: string | null) => void;
  lastDay: string;
  onPlay: () => void;
};

export default function Scrubber({ people, today, day, setDay, lastDay, onPlay }: Props) {
  const days = useMemo(() => daysLeft(today), [today]);
  const [playing, setPlaying] = useState(false);
  // play only the stretch when someone's somewhere, starting today or the day before the next trip
  const [from, to] = useMemo(() => {
    const stops = people.flatMap((p) => p.stops);
    const a = stops.reduce((m, s) => (s.start < m ? s.start : m), days[days.length - 1]);
    const b = stops.reduce((m, s) => (s.end > m ? s.end : m), days[0]);
    return [Math.max(0, days.indexOf(addDays(a, -1))), days.includes(b) ? days.indexOf(b) : days.length - 1];
  }, [people, days]);
  const idx = day ? Math.max(0, days.indexOf(day)) : 0;

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      const i = days.indexOf(day ?? days[0]) + 1;
      if (i <= to) return setDay(days[i]);
      setPlaying(false); // finished the break: land back on everyone's stops
      setDay(null);
    }, 1000);
    return () => clearInterval(t);
  }, [playing, day, days, to, setDay]);

  // nothing to scrub through until someone adds a trip
  if (!people.some((p) => p.stops.length)) return null;

  const here = day ? whereOn(people, day) : [];
  const places = day ? cluster(here).length : 0;
  const everything = today > BREAK_START ? "Rest of break" : "Whole break";

  return (
    <div className="card pointer-events-auto mx-auto w-full max-w-xl p-3 sm:p-4">
      <div className="flex items-center gap-3">
        <button
          className="btn-primary h-11 w-11 shrink-0 p-0 text-lg"
          onClick={() => {
            if (!playing) {
              if (!day || idx < from || idx >= to) setDay(days[from]);
              onPlay();
            }
            setPlaying((p) => !p);
          }}
          aria-label={playing ? "Pause" : "Play through the break"}
        >
          {playing ? "⏸" : "▶"}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="h-display truncate text-xl font-semibold">
              {day ? (day === today ? "Today" : fmt(day, true)) : everything}
            </span>
            <span className="shrink-0 text-sm text-ink-soft">
              {day
                ? here.length
                  ? `${here.length} classmate${here.length > 1 ? "s" : ""} · ${places} place${places > 1 ? "s" : ""}`
                  : "nobody yet"
                : "all stops"}
            </span>
          </div>
          <input
            type="range"
            className="scrub mt-1 w-full"
            min={0}
            max={days.length - 1}
            value={idx}
            onChange={(e) => {
              setPlaying(false);
              setDay(days[Number(e.target.value)]);
            }}
            aria-label="Pick a day"
          />
          <div className="flex justify-between text-[11px] font-bold text-ink-soft">
            <span>{fmt(days[0])}</span>
            <button
              className="-my-2 px-2 py-2 underline decoration-dotted"
              onClick={() => {
                setPlaying(false);
                setDay(day ? null : lastDay);
              }}
            >
              {day ? `show ${everything.toLowerCase()}` : "pick a day"}
            </button>
            <span>{fmt(days[days.length - 1])}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
