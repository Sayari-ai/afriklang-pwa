import { NextResponse } from "next/server";

/**
 * The build this server runs (next.config.ts APP_BUILD). A page saved by an older build asks it,
 * to load the next page in full rather than through the router (src/lib/campaign/stale-build.ts).
 */
export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ build: process.env.NEXT_PUBLIC_APP_BUILD ?? "" }, { headers: { "Cache-Control": "no-store" } });
}
