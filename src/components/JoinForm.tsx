"use client";

import { useState } from "react";
import { EMOJIS, type Person, type Stop } from "@/lib/types";
import StopForm from "./StopForm";
import { EmojiGrid, api } from "./ui";

export default function JoinForm({ onJoined }: { onJoined: (me: Person, editToken: string, stop: Stop) => void }) {
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState(() => EMOJIS[Math.floor(Math.random() * EMOJIS.length)]);
  const [picking, setPicking] = useState(false);

  return (
    <StopForm
      submitLabel={`Put me on the map ${emoji}`}
      onSave={async (stop) => {
        if (name.trim().length < 2) throw new Error("Add your name so classmates know it's you");
        const r = await api<{ me: Person; editToken: string }>("/api/join", {
          method: "POST",
          json: { name, emoji, stops: [stop] },
        });
        onJoined(r.me, r.editToken, r.me.stops[0]);
      }}
    >
      <div>
        <h2 className="h-display text-xl font-semibold">Where will you be?</h2>
        <p className="text-sm text-ink-soft">No account needed. You can add more stops after this one.</p>
      </div>
      <div>
        <label className="label" htmlFor="name">Your name</label>
        <div className="flex gap-2">
          <button
            type="button"
            className="h-12 w-12 shrink-0 rounded-2xl border border-line bg-berry-soft text-2xl"
            onClick={() => setPicking((v) => !v)}
            aria-label="Change your emoji"
            aria-expanded={picking}
          >
            {emoji}
          </button>
          <input id="name" className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="First name + last initial" autoComplete="name" />
        </div>
        {picking && (
          <EmojiGrid
            value={emoji}
            onPick={(e) => {
              setEmoji(e);
              setPicking(false);
            }}
          />
        )}
      </div>
    </StopForm>
  );
}
