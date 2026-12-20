import { NextResponse, type NextRequest } from "next/server";
import { fail, personFromToken, setSession } from "@/lib/auth";

/** Opening your private edit link on another phone makes that phone yours too. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const me = await personFromToken(body.token);
  if (!me) return fail("That edit link doesn't work anymore", 404);
  return setSession(NextResponse.json({ ok: true }), me.id);
}
