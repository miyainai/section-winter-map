import { NextResponse, type NextRequest } from "next/server";
import { listPeople } from "@/lib/store";
import { INVITE_KEY, configError, currentUser, editToken, fail, hasInvite, locked } from "@/lib/auth";

/** Everything the app needs. Needs the share link, or a cookie from having joined. */
export async function GET(req: NextRequest) {
  const cfg = configError();
  if (cfg) return fail(cfg, 500);
  const me = await currentUser(req);
  if (!me && !hasInvite(req)) return locked();
  const all = await listPeople();
  const people = all.sort((a, b) => a.name.localeCompare(b.name));
  return NextResponse.json(
    { me, people, editToken: me ? editToken(me.id) : null, inviteKey: INVITE_KEY },
    { headers: { "Cache-Control": "no-store" } },
  );
}
