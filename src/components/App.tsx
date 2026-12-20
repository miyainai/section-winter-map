"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Person, Stop } from "@/lib/types";
import { BREAK_END, BREAK_START, daysLeft, fmt, fmtRange, localToday } from "@/lib/dates";
import { hangoutsFor, meetWindows, notOver, whereOn } from "@/lib/match";
import MapView, { CAMPUS, type Focus } from "./MapView";
import Scrubber from "./Scrubber";
import TripPanel from "./TripPanel";
import JoinForm from "./JoinForm";
import LockedScreen from "./LockedScreen";
import WithMe from "./WithMe";
import { SECTION, Snow, api, keepMapKey, readMapKey, shareLink, shareOrCopy } from "./ui";

type Tab = "map" | "with" | "trip";
type State = { me: Person | null; people: Person[]; editToken: string | null; inviteKey: string };

const TABS: [Tab, string, string][] = [
  ["map", "🗺️", "Map"],
  ["with", "👯", "With me"],
  ["trip", "✈️", "My trip"],
];

const SEEN_KEY = "wbm:seen";
function readSeen(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** Private edit links look like https://site/#edit=<token>; the # part never reaches server logs. */
async function claimFromHash() {
  const m = window.location.hash.match(/^#edit=(.+)$/);
  if (!m) return null;
  history.replaceState(null, "", window.location.pathname);
  try {
    await api("/api/claim", { method: "POST", json: { token: m[1] } });
    return "You can edit your trip on this phone now";
  } catch (e) {
    return (e as Error).message;
  }
}

export default function App() {
  const [status, setStatus] = useState<"loading" | "ready" | "error" | "locked">("loading");
  const [errorText, setErrorText] = useState("");
  const [me, setMe] = useState<Person | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [token, setToken] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("map"); // desktop always shows the map, so "map" means "with me" there
  const [day, setDayRaw] = useState<string | null>(null);
  const [lastDay, setLastDay] = useState(BREAK_START);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [today, setToday] = useState("");
  const [seen, setSeen] = useState<string[]>([]); // overlaps already looked at on this phone
  const [toast, setToast] = useState("");
  const saving = useRef(0); // ignore background refreshes that raced with a save
  const panel = useRef<HTMLElement>(null);

  const setDay = useCallback((d: string | null) => {
    setDayRaw(d);
    if (d) setLastDay(d);
  }, []);

  const load = useCallback(async (first = false) => {
    const before = saving.current;
    try {
      if (first) {
        readMapKey();
        const msg = await claimFromHash();
        if (msg) setToast(msg);
        setSeen(readSeen());
      }
      const d = await api<State>("/api/state");
      if (saving.current !== before) return;
      if (first) keepMapKey(d.inviteKey);
      // re-read the date on every refresh, so a tab left open overnight moves on by itself
      const now = localToday();
      const firstDay = daysLeft(now)[0];
      setToday(now);
      setLastDay((d) => (d < firstDay ? firstDay : d));
      if (first) setDayRaw(whereOn(d.people, now).length ? now : null); // open on today if anyone's anywhere
      else setDayRaw((d) => (d && d < firstDay ? firstDay : d));
      setMe(d.me);
      setPeople(d.people);
      setToken(d.editToken);
      setStatus("ready");
    } catch (e) {
      if ((e as { status?: number }).status === 403) {
        setPeople([]);
        setStatus("locked");
        return;
      }
      if (!first) return; // keep showing what we have if a background refresh fails
      setErrorText((e as Error).message);
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    // state is only set after the request resolves
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load(true);
  }, [load]);

  // opening the real link in a tab that's already on this page only changes the # part
  useEffect(() => {
    const onHash = () => /^#(k|edit)=/.test(window.location.hash) && load(true);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [load]);

  // pick up new classmates without a manual refresh
  useEffect(() => {
    if (status !== "ready") return;
    const refresh = () => document.visibilityState === "visible" && load();
    const t = setInterval(refresh, 30_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [status, load]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    panel.current?.scrollTo(0, 0);
  }, [tab]);

  async function save(patch: Partial<Person>): Promise<Person> {
    if (!me) throw new Error("Add yourself to the map first");
    const put = (next: Person) => {
      setMe(next);
      setPeople((ps) => ps.map((p) => (p.id === next.id ? next : p)));
    };
    const before = me;
    saving.current++;
    put({ ...me, ...patch });
    try {
      const { me: saved } = await api<{ me: Person }>("/api/me", { method: "PUT", json: patch });
      put(saved);
      return saved;
    } catch (e) {
      put(before);
      setToast(`Not saved. ${(e as Error).message}`);
      throw e;
    } finally {
      saving.current++;
    }
  }
  // for one-tap edits, where the toast is all the error handling needed
  const saveQuietly = (patch: Partial<Person>) => save(patch).catch(() => me!);

  function showStop(s: Stop) {
    setDay(null);
    setFocus({ points: [[s.lat, s.lng]], key: Date.now() });
    if (window.innerWidth < 1024) setTab("map");
  }

  async function invite() {
    const r = await shareOrCopy({
      text: `Where's ${SECTION} over break? Add where you'll be so we can meet up ❄️`,
      url: shareLink(),
    });
    if (r === "copied") setToast("Link copied. Paste it in the group chat!");
    if (r === "failed") window.prompt("Copy the link:", shareLink());
  }

  async function shareEditLink() {
    const url = `${window.location.origin}/#edit=${token}`;
    const r = await shareOrCopy({ url });
    if (r === "copied") setToast("Private edit link copied");
    if (r === "failed") window.prompt("Copy your private edit link:", url);
  }

  if (status === "loading")
    return <div className="flex h-dvh animate-bounce items-center justify-center text-4xl" role="status" aria-label="Loading the map">❄️</div>;
  if (status === "locked") return <LockedScreen onUnlocked={() => load(true)} />;
  if (status === "error")
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="h-display text-xl font-semibold">Couldn&apos;t load the map</p>
        <p className="text-ink-soft">{errorText}</p>
        <button className="btn-primary" onClick={() => load(true)}>Try again</button>
      </div>
    );

  const upcoming = notOver(people, today);
  const mapped = upcoming.filter((p) => p.stops.length).length;
  const panelTab = tab === "map" ? "with" : tab;

  // the reminder: who you overlap with now or next
  const together = me ? hangoutsFor(me, people).filter((h) => h.kind === "same" && h.end >= today) : [];
  const keyOf = (h: (typeof together)[number]) => `${h.person.id}:${h.myStop.id}`;
  const unseen = new Set(together.map(keyOf).filter((k) => !seen.includes(k))).size;
  const next = (me?.stops ?? [])
    .flatMap((stop) => meetWindows(together.filter((h) => h.myStop.id === stop.id), today).map((w) => ({ ...w, stop })))
    .sort((a, b) => a.start.localeCompare(b.start))[0];

  function openWith() {
    const keys = together.map(keyOf);
    setSeen(keys);
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify(keys));
    } catch {} // private browsing: the badge just comes back next visit
    setTab("with");
  }
  const go = (t: Tab) => (t === "with" ? openWith() : setTab(t));

  return (
    <div className="flex h-dvh flex-col overflow-hidden lg:grid lg:grid-cols-[440px_1fr] lg:grid-rows-[auto_1fr]">
      <header className="relative z-20 shrink-0 bg-gradient-to-br from-sky via-paper to-berry-soft px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 lg:border-r lg:border-line lg:px-5 lg:pt-5">
        <Snow />
        <div className="relative flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="h-display truncate text-xl font-semibold lg:text-2xl">Where&apos;s {SECTION}? ❄️</h1>
            <p className="truncate text-sm text-ink-soft">
              {mapped === 0 ? "Winter break" : `${mapped} on the map`} · {fmt(BREAK_START)} – {fmt(BREAK_END)}
            </p>
          </div>
          <button className="btn-ghost min-h-11 shrink-0 text-sm" onClick={invite}>Invite</button>
        </div>
        <nav className="relative mt-4 hidden grid-cols-2 gap-1 rounded-full bg-paper/80 p-1 text-sm font-bold shadow-sm lg:grid">
          {TABS.slice(1).map(([t, icon, label]) => (
            <button
              key={t}
              onClick={() => go(t)}
              aria-current={panelTab === t}
              className={`rounded-full py-2 ${panelTab === t ? "bg-ink text-white" : "text-ink-soft hover:text-ink"}`}
            >
              {icon} {label}
            </button>
          ))}
        </nav>
      </header>

      <div className="relative min-h-0 flex-1 lg:contents">
        <section className="absolute inset-0 lg:relative lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <MapView people={people} today={today} meId={me?.id ?? null} day={day} focus={focus} />
          {next && (
            <button
              onClick={openWith}
              className="card absolute top-3 left-1/2 z-10 flex w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 items-center gap-3 border-berry px-3 py-2.5 text-left"
            >
              <span className="wave text-2xl">{next.people[0].emoji}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold">
                  You + {next.people.length > 2 ? `${next.people.length} classmates` : next.people.map((p) => p.name.split(" ")[0]).join(" + ")} in {next.stop.place}
                </span>
                <span className="block text-sm text-ink-soft">
                  {next.start <= today ? `Right now, until ${fmt(next.end)}` : fmtRange(next.start, next.end)}
                </span>
              </span>
              <span className="text-ink-soft">›</span>
            </button>
          )}
          <div className="pointer-events-none absolute inset-x-3 bottom-6 z-10 space-y-3">
            {mapped === 0 && (
              <div className="card mx-auto max-w-sm text-center">
                <p className="h-display text-lg font-semibold">No one&apos;s on the map yet</p>
                <p className="text-sm text-ink-soft">Add where you&apos;ll be and you&apos;ll be the first pin.</p>
              </div>
            )}
            {!me?.stops.length && (
              <div className="text-center lg:hidden">
                <button className="btn-primary pointer-events-auto px-6 py-3 text-lg" onClick={() => setTab("trip")}>
                  Add where I&apos;ll be
                </button>
              </div>
            )}
            <Scrubber people={upcoming} today={today} day={day} setDay={setDay} lastDay={lastDay}
              onPlay={() =>
                setFocus({
                  points: [[CAMPUS.lat, CAMPUS.lng], ...upcoming.flatMap((p) => p.stops.map((s): [number, number] => [s.lat, s.lng]))],
                  key: Date.now(),
                })
              }
            />
          </div>
        </section>

        <aside
          ref={panel}
          className={`absolute inset-0 z-10 overflow-y-auto overscroll-contain bg-cream p-4 pb-10 lg:static lg:col-start-1 lg:row-start-2 lg:block lg:border-r lg:border-line ${tab === "map" ? "hidden" : ""}`}
        >
          {panelTab === "with" && <WithMe me={me} people={people} today={today} goTrip={() => setTab("trip")} onShow={showStop} />}
          {panelTab === "trip" &&
            (me ? (
              <TripPanel
                key={me.id}
                me={me}
                save={save}
                saveQuietly={saveQuietly}
                onShow={showStop}
                onEditLink={shareEditLink}
                onLeave={async () => {
                  try {
                    await api("/api/me", { method: "DELETE" });
                    saving.current++;
                    setPeople((ps) => ps.filter((p) => p.id !== me.id));
                    setMe(null);
                    setToken(null);
                    setToast("You're off the map");
                  } catch (e) {
                    setToast((e as Error).message);
                  }
                }}
              />
            ) : (
              <JoinForm
                onJoined={(p, t, s) => {
                  saving.current++;
                  setMe(p);
                  setToken(t);
                  setPeople((ps) => [...ps, p].sort((a, b) => a.name.localeCompare(b.name)));
                  setToast(`You're on the map, ${p.name.split(" ")[0]}! 🎉`);
                  showStop(s);
                }}
              />
            ))}
        </aside>
      </div>

      <nav className="z-20 grid shrink-0 grid-cols-3 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] lg:hidden">
        {TABS.map(([t, icon, label]) => (
          <button
            key={t}
            onClick={() => go(t)}
            aria-current={tab === t}
            className={`flex min-h-14 flex-col items-center justify-center text-xs font-bold ${tab === t ? "text-ink" : "text-ink-soft opacity-70"}`}
          >
            <span className={`rounded-full px-4 text-xl leading-7 ${tab === t ? "bg-berry-soft" : ""} relative`}>
              {icon}
              {t === "with" && unseen > 0 && (
                <span className="absolute -top-1 right-1 min-w-5 rounded-full bg-berry px-1 text-center text-xs leading-5 text-white">{unseen}</span>
              )}
            </span>
            {label}
          </button>
        ))}
      </nav>

      {toast && (
        <div role="status" className="fixed top-[max(5rem,calc(env(safe-area-inset-top)+4.5rem))] left-1/2 z-50 w-max max-w-[90vw] -translate-x-1/2 rounded-2xl bg-ink px-4 py-2 text-center text-sm text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
