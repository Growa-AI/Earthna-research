import { NextRequest, NextResponse } from "next/server";
import { requireEarthnaReader } from "@/lib/auth/access";
import { clampTreeBbox, fetchOsmTrees } from "@/lib/osm/trees";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const gate = await requireEarthnaReader();
  if (!gate.ok) {
    return NextResponse.json(
      { error: gate.reason },
      { status: gate.reason === "unauthenticated" ? 401 : 403 },
    );
  }

  const sp = req.nextUrl.searchParams;
  const west = Number(sp.get("west"));
  const south = Number(sp.get("south"));
  const east = Number(sp.get("east"));
  const north = Number(sp.get("north"));

  if (
    ![west, south, east, north].every((n) => Number.isFinite(n)) ||
    west >= east ||
    south >= north
  ) {
    return NextResponse.json(
      { error: "west,south,east,north bbox required" },
      { status: 400 },
    );
  }

  // Qatar-ish hard bounds to avoid accidental worldwide pulls.
  if (west < 50.2 || east > 52.8 || south < 24.0 || north > 27.0) {
    return NextResponse.json({ error: "bbox outside Qatar envelope" }, { status: 400 });
  }

  try {
    const bbox = clampTreeBbox({ west, south, east, north });
    const trees = await fetchOsmTrees(bbox);
    return NextResponse.json(
      {
        trees,
        count: trees.length,
        bbox,
        source: "OpenStreetMap · natural=tree",
        note: "CGIS has no official individual-plant inventory; OSM tree points fill street/park specimens where mapped.",
      },
      {
        headers: {
          "Cache-Control": "private, max-age=120, stale-while-revalidate=600",
        },
      },
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "tree fetch failed" },
      { status: 502 },
    );
  }
}
