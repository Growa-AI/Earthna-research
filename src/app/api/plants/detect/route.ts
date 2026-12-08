import { NextRequest, NextResponse } from "next/server";
import { requireEarthnaReader } from "@/lib/auth/access";
import { detectPlantsFromImagery } from "@/lib/plants/detectFromImagery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 25;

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

  if (west < 50.2 || east > 52.8 || south < 24.0 || north > 27.0) {
    return NextResponse.json({ error: "bbox outside Qatar envelope" }, { status: 400 });
  }

  // Keep detection tractable — shrink oversized views around center.
  // ~0.03° ≈ 3 km; detector covers up to 64 imagery tiles inside this window.
  const maxDeg = 0.03;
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
    const plants = await detectPlantsFromImagery(
      { west: w, south: s, east: e, north: n },
      { limit: 4500, minScore: 0.08 },
    );
    return NextResponse.json({
      plants,
      count: plants.length,
      bbox: { west: w, south: s, east: e, north: n },
      source: "Esri World Imagery canopy polygons",
      note: "Each plant includes a closed canopy ring traced from imagery — not CGIS area blobs.",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "detect failed" },
      { status: 502 },
    );
  }
}
