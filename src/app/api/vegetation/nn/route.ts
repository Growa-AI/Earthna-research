import { NextRequest, NextResponse } from "next/server";
import { requireEarthnaReader } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";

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
  const limit = Math.min(8000, Math.max(1, Number(sp.get("limit") || 4000)));
  const minArea = Number(sp.get("min_area") || 25);
  const maxArea = Number(sp.get("max_area") || 2500);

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

  if (west < 50.2 || east > 52.8 || south < 24.0 || north > 27.0) {
    return NextResponse.json({ error: "bbox outside Qatar envelope" }, { status: 400 });
  }

  // Keep requests tractable for SceneView.
  const maxDeg = 0.04;
  let w = west;
  let e = east;
  let s = south;
  let n = north;
  if (e - w > maxDeg || n - s > maxDeg) {
    const mx = (w + e) / 2;
    const my = (s + n) / 2;
    const hx = Math.min(maxDeg / 2, (e - w) / 2);
    const hy = Math.min(maxDeg / 2, (n - s) / 2);
    w = mx - hx;
    e = mx + hx;
    s = my - hy;
    n = my + hy;
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("earthna_nn_vegetation_in_bbox", {
      west: w,
      south: s,
      east: e,
      north: n,
      max_features: limit,
      min_area: minArea,
      max_area: maxArea,
    });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 502 });
    }
    const fc = data ?? { type: "FeatureCollection", features: [] };
    const count = Array.isArray(fc.features) ? fc.features.length : 0;
    return NextResponse.json({
      ...fc,
      count,
      bbox: { west: w, south: s, east: e, north: n },
      source: "earthna.nn_vegetation",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "nn vegetation query failed" },
      { status: 502 },
    );
  }
}
