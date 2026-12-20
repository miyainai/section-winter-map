import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { listPeople, savePerson } from "@/lib/store";
import { cleanEmoji, cleanName, cleanStops, configError, currentUser, editToken, fail, hasInvite, locked, setSession } from "@/lib/auth";
import { COLORS, EMOJIS, type Person } from "@/lib/types";

const MAX_PEOPLE = 300;

/** Add yourself to the map: a name, an emoji and (usually) a first stop. No login. */
export async function POST(req: NextRequest) {
  const cfg = configError();
  if (cfg) return fail(cfg, 500);
  if (!hasInvite(req)) return locked();
  const body = await req.json().catch(() => ({}));
  const name = cleanName(body.name);
  if (name.length < 2) return fail("Add your name so classmates know it's you");
  const stops = cleanStops(body.stops ?? []);
  if (!stops) return fail("Something's off with that stop. Check the city and dates.");
  if (await currentUser(req)) return fail("You're already on the map. Refresh to see your trip.", 409);

  const people = await listPeople();
  if (people.length >= MAX_PEOPLE) return fail("The map is full", 409);
  if (people.some((p) => p.name.toLowerCase() === name.toLowerCase()))
    return fail(`${name} is already on the map. If that's you, open your private edit link. If not, add a last initial.`, 409);

  const person: Person = {
    id: crypto.randomUUID(),
    name,
    emoji: cleanEmoji(body.emoji, EMOJIS[0]),
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    stops,
    updatedAt: Date.now(),
  };
  await savePerson(person);
  return setSession(NextResponse.json({ me: person, editToken: editToken(person.id) }), person.id);
}
