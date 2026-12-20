"use client";

import { useState } from "react";
import { Snow, api, keepMapKey } from "./ui";

export default function LockedScreen({ onUnlocked }: { onUnlocked: () => void }) {
  const [pin, setPin] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!pin.trim()) return setErr("Type the pin first");
    setBusy(true);
    setErr("");
    try {
      const { inviteKey } = await api<{ inviteKey: string }>("/api/unlock", { method: "POST", json: { pin } });
      keepMapKey(inviteKey);
      onUnlocked();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="relative flex h-dvh flex-col items-center justify-center gap-2 bg-gradient-to-b from-sky to-cream p-6 text-center">
      <Snow count={24} />
      <p className="text-5xl">🔒</p>
      <h1 className="h-display text-2xl font-semibold">This map is private</h1>
      <p className="max-w-xs text-ink-soft">Open the full link from your section&apos;s group chat, or type the pin.</p>
      <form onSubmit={submit} className="relative mt-4 w-full max-w-xs space-y-3" noValidate>
        <input
          className="input text-center"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          placeholder="Section pin"
          aria-label="Section pin"
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          maxLength={40}
        />
        {err && <p role="alert" className="text-sm font-bold">{err}</p>}
        <button className="btn-primary w-full py-3" disabled={busy}>{busy ? "Checking…" : "Open the map"}</button>
      </form>
    </main>
  );
}
