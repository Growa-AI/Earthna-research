/**
 * Individual plants as canopy polygons (not CGIS area blobs, not bare points).
 * OSM trees + imagery-traced canopy rings.
 */

import type { OsmTree } from "@/lib/osm/trees";
import { circleRing } from "@/lib/plants/geometry";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ArcAny = any;

export type PlantPoint = {
  lon: number;
  lat: number;
  kind: "osm" | "imagery";
  label?: string | null;
  heightM?: number | null;
  score?: number;
  /** Closed canopy footprint [lon, lat][]. */
  ring: [number, number][];
  radiusM: number;
};

export const PLANT_FILL = "#00FF6A";
export const PLANT_FILL_IMAGERY = "#B8FF2E";

function canopySymbol(kind: "osm" | "imagery") {
  const fill =
    kind === "osm" ? [0, 255, 106, 0.88] : [184, 255, 46, 0.84];
  return {
    type: "simple-fill",
    color: fill,
    outline: {
      color: [6, 32, 12, 1],
      width: 1.6,
    },
  };
}

/** Normalize SceneView extent to WGS84 lon/lat (fixes mercator → empty OSM). */
export function extentToWgs84(ext: {
  xmin: number;
  ymin: number;
  xmax: number;
  ymax: number;
  spatialReference?: { isWGS84?: boolean; wkid?: number };
}): { west: number; south: number; east: number; north: number } | null {
  let west = ext.xmin;
  let south = ext.ymin;
  let east = ext.xmax;
  let north = ext.ymax;

  const looksMercator =
    Math.abs(west) > 180 ||
    Math.abs(east) > 180 ||
    Math.abs(south) > 90 ||
    Math.abs(north) > 90;

  if (looksMercator) {
    const toLon = (x: number) => (x / 20037508.34) * 180;
    const toLat = (y: number) => {
      const lat = (y / 20037508.34) * 180;
      return (
        (180 / Math.PI) *
        (2 * Math.atan(Math.exp((lat * Math.PI) / 180)) - Math.PI / 2)
      );
    };
    west = toLon(ext.xmin);
    east = toLon(ext.xmax);
    south = toLat(ext.ymin);
    north = toLat(ext.ymax);
  }

  if (
    ![west, south, east, north].every((n) => Number.isFinite(n)) ||
    west >= east ||
    south >= north
  ) {
    return null;
  }
  return { west, south, east, north };
}

function osmRadiusM(t: OsmTree) {
  if (t.heightM && Number.isFinite(t.heightM)) {
    return Math.max(2.2, Math.min(9, t.heightM * 0.38));
  }
  return 3.4;
}

export async function fetchPlantPointsForExtent(extent: {
  xmin: number;
  ymin: number;
  xmax: number;
  ymax: number;
}): Promise<{ plants: PlantPoint[]; osm: number; imagery: number; error?: string }> {
  const bbox = extentToWgs84(extent);
  if (!bbox) {
    return { plants: [], osm: 0, imagery: 0, error: "invalid extent" };
  }

  const params = new URLSearchParams({
    west: String(bbox.west),
    south: String(bbox.south),
    east: String(bbox.east),
    north: String(bbox.north),
  });

  const [osmRes, imgRes] = await Promise.all([
    fetch(`/api/osm/trees?${params}`, { cache: "no-store" })
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .catch(() => ({ ok: false, j: { trees: [] } })),
    fetch(`/api/plants/detect?${params}`, { cache: "no-store" })
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .catch(() => ({ ok: false, j: { plants: [] } })),
  ]);

  const plants: PlantPoint[] = [];
  const seen = new Set<string>();
  // Keep neighbouring street trees as separate canopy polygons (~4 m).
  const cell = 0.000035;

  const osmTrees = (osmRes.ok ? osmRes.j.trees : []) as OsmTree[];
  for (const t of osmTrees) {
    const key = `${Math.round(t.lon / cell)}_${Math.round(t.lat / cell)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const radiusM = osmRadiusM(t);
    plants.push({
      lon: t.lon,
      lat: t.lat,
      kind: "osm",
      label: t.species || t.genus,
      heightM: t.heightM,
      radiusM,
      ring: circleRing(t.lon, t.lat, radiusM, 14),
    });
  }

  const detected = (imgRes.ok ? imgRes.j.plants : []) as Array<{
    lon: number;
    lat: number;
    score: number;
    ring?: [number, number][];
    radiusM?: number;
  }>;
  for (const p of detected) {
    const key = `${Math.round(p.lon / cell)}_${Math.round(p.lat / cell)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const radiusM = p.radiusM && p.radiusM > 0 ? p.radiusM : 3.2;
    const ring =
      p.ring && p.ring.length >= 4 ? p.ring : circleRing(p.lon, p.lat, radiusM, 14);
    plants.push({
      lon: p.lon,
      lat: p.lat,
      kind: "imagery",
      score: p.score,
      radiusM,
      ring,
    });
  }

  const errParts = [
    !osmRes.ok ? osmRes.j.error : null,
    !imgRes.ok ? imgRes.j.error : null,
  ].filter(Boolean);

  return {
    plants,
    osm: osmTrees.length,
    imagery: detected.length,
    error: plants.length ? undefined : errParts.join(" · ") || undefined,
  };
}

/** Draw each plant as a canopy polygon with a strong green fill + dark outline. */
export function buildTreeGraphicsLayer(opts: {
  arc: Record<string, ArcAny>;
  plants: PlantPoint[];
  use3d?: boolean;
}): ArcAny {
  const { arc, plants } = opts;
  const wgs84 = { wkid: 4326 };
  const graphics = plants.map((t) => {
    const geometry = arc.Polygon
      ? new arc.Polygon({ rings: [t.ring], spatialReference: wgs84 })
      : { type: "polygon", rings: [t.ring], spatialReference: wgs84 };
    return new arc.Graphic({
      geometry,
      attributes: {
        kind: t.kind,
        label: t.label,
        height_m: t.heightM,
        score: t.score,
        radius_m: t.radiusM,
      },
      symbol: canopySymbol(t.kind),
    });
  });

  return new arc.GraphicsLayer({
    title: "Individual plant canopies",
    listMode: "hide",
    elevationInfo: { mode: "on-the-ground" },
    graphics,
  });
}
