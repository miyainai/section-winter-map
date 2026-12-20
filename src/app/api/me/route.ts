import { NextResponse, type NextRequest } from "next/server";
import { deletePerson, savePerson } from "@/lib/store";
import { cleanEmoji, cleanStops, clearSession, currentUser, fail } from "@/lib/auth";

export async function PUT(req: NextRequest) {
  const me = await currentUser(req);
  if (!me) return fail("Not signed in", 401);
  const body = await req.json().catch(() => ({}));
  const next = { ...me, updatedAt: Date.now() };
  if ("emoji" in body) next.emoji = cleanEmoji(body.emoji, me.emoji);
  if ("stops" in body) {
    const stops = cleanStops(body.stops);
    if (!stops) return fail("Something's off with that stop — check the place and dates");
    next.stops = stops;
  }
  await savePerson(next);
  return NextResponse.json({ me: next });
}

/** Leave the map: removes all of your data. */
export async function DELETE(req: NextRequest) {
  const me = await currentUser(req);
  if (!me) return fail("Not signed in", 401);
  await deletePerson(me.id);
  return clearSession(NextResponse.json({ ok: true }));
}
