import { NextResponse, type NextRequest } from "next/server";
import { countTry, undoTry } from "@/lib/store";
import { INVITE_KEY, anonymousId, configError, fail, pinMatches } from "@/lib/auth";

const WINDOW = 15 * 60;
// Campus wifi can put many classmates behind one address, so the per-address limit isn't tiny.
const PER_ADDRESS = 10;
const EVERYONE = 200;

/** Backup for people who only have the plain address: trade the spoken pin for the share link's code. */
export async function POST(req: NextRequest) {
  const cfg = configError();
  if (cfg) return fail(cfg, 500);
  const body = await req.json().catch(() => ({}));

  // count first, then check, so a burst of parallel guesses can't slip past the limit
  const keys = [`wbm:pin:${anonymousId(req)}`, "wbm:pin:all"];
  const [mine, all] = await Promise.all(keys.map((k) => countTry(k, WINDOW)));
  if (mine > PER_ADDRESS || all > EVERYONE)
    return fail("Too many tries. Wait 15 minutes, or open the full link from your group chat.", 429);

  if (!pinMatches(body.pin)) return fail("That's not the pin. Try again?", 401);
  await Promise.all(keys.map(undoTry)); // right answers don't use up tries
  return NextResponse.json({ inviteKey: INVITE_KEY });
}
