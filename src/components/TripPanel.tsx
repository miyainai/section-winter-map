"use client";

import { useState } from "react";
import type { Person, Stop } from "@/lib/types";
import { fmtRange, overlap } from "@/lib/dates";
import StopForm from "./StopForm";
import { Avatar, EmojiGrid } from "./ui";

export default function TripPanel({
  me,
  save,
  saveQuietly,
  onShow,
  onLeave,
  onEditLink,
}: {
  me: Person;
  save: (patch: Partial<Person>) => Promise<Person>;
  saveQuietly: (patch: Partial<Person>) => void;
  onShow: (s: Stop) => void;
  onLeave: () => void;
  onEditLink: () => void;
}) {
  const [editing, setEditing] = useState<string | "new" | null>(me.stops.length ? null : "new");
  const [pickEmoji, setPickEmoji] = useState(false);

  const clash = (s: Stop) => me.stops.some((o) => o.id !== s.id && overlap(o.start, o.end, s.start, s.end));

  async function upsert(s: Stop) {
    const stops = [...me.stops.filter((x) => x.id !== s.id), s].sort((a, b) => a.start.localeCompare(b.start));
    const saved = await save({ stops });
    setEditing(null);
    onShow(saved.stops.find((x) => x.place === s.place && x.start === s.start) ?? s);
  }

  return (
    <div className="space-y-5">
      <section className="card">
        <div className="flex items-center gap-3">
          <button onClick={() => setPickEmoji((v) => !v)} className="transition hover:scale-105" aria-label="Change emoji">
            <Avatar p={me} size={56} />
          </button>
          <div>
            <div className="h-display text-xl font-semibold">{me.name}</div>
            <div className="text-sm text-ink-soft">Tap the emoji to change it</div>
          </div>
        </div>
        {pickEmoji && (
          <EmojiGrid
            value={me.emoji}
            onPick={(e) => {
              saveQuietly({ emoji: e });
              setPickEmoji(false);
            }}
          />
        )}
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="h-display text-lg font-semibold">My stops</h2>
          {editing === null && (
            <button className="btn-ghost py-1.5 text-sm" onClick={() => setEditing("new")}>+ Add a stop</button>
          )}
        </div>

        {editing === "new" && <StopForm submitLabel="Add stop" onSave={upsert} onCancel={me.stops.length ? () => setEditing(null) : undefined} />}

        {me.stops.length === 0 && editing !== "new" && (
          <p className="card text-ink-soft">No stops yet. Add where you&apos;ll be — even “Boston the whole time” helps!</p>
        )}

        <ol className="relative mt-2 space-y-3 border-l-2 border-dashed border-line pl-5">
          {me.stops.map((s, i) =>
            editing === s.id ? (
              <li key={s.id}><StopForm initial={s} submitLabel="Save stop" onSave={upsert} onCancel={() => setEditing(null)} /></li>
            ) : (
              <li key={s.id} className="card relative py-3">
                <span className="absolute top-4 -left-[31px] flex h-5 w-5 items-center justify-center rounded-full bg-berry text-[11px] font-bold text-white">
                  {i + 1}
                </span>
                <div className="flex items-start justify-between gap-2">
                  <button className="text-left" onClick={() => onShow(s)}>
                    <div className="font-bold">{s.place}</div>
                    <div className="text-sm text-ink-soft">{s.region}</div>
                    <div className="mt-1 text-sm font-semibold">{fmtRange(s.start, s.end)}</div>
                    {s.note && <div className="mt-1 text-sm italic text-ink-soft">“{s.note}”</div>}
                    {clash(s) && <div className="mt-1 text-xs text-berry">Overlaps another stop — intentional?</div>}
                  </button>
                  <div className="flex shrink-0 gap-1">
                    <button className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-cream" onClick={() => setEditing(s.id)} aria-label="Edit">✏️</button>
                    <button
                      className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-cream"
                      onClick={() => saveQuietly({ stops: me.stops.filter((x) => x.id !== s.id) })}
                      aria-label="Delete"
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              </li>
            ),
          )}
        </ol>
      </section>

      <section className="card space-y-2">
        <h2 className="font-bold">Switching phones?</h2>
        <p className="text-sm text-ink-soft">
          This phone remembers you. To edit from another one, send yourself your private link. Don&apos;t post it in
          the group chat: anyone who opens it can edit your trip.
        </p>
        <button className="btn-ghost" onClick={onEditLink}>Get my private edit link</button>
      </section>

      <section className="text-center">
        <button
          className="min-h-11 px-3 text-sm text-ink-soft underline decoration-dotted"
          onClick={() => confirm("Remove yourself and all your trips from the map? This can't be undone.") && onLeave()}
        >
          Remove me from the map
        </button>
      </section>
    </div>
  );
}
