/**
 * Individual plants are not in CGIS vegetation polygons (those are area blobs).
 * Combine OSM tree points + imagery canopy peaks so each plant is a marker.
 */

import type { OsmTree } from "@/lib/osm/trees";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ArcAny = any;

export type PlantPoint = {
  lon: number;
  lat: number;
  kind: "osm" | "imagery";
  label?: string | null;
  heightM?: number | null;
  score?: number;
};

export const PLANT_POINT_COLOR = "#00FF6A";

export function treeSymbol3d(heightM: number | null | undefined) {
  const h = Math.max(5, Math.min(14, heightM ?? 8));
  const w = Math.max(2.4, Math.min(7, h * 0.5));
  return {
    type: "point-3d",
    symbolLayers: [
      {
        type: "object",
        resource: { primitive: "cone" },
        height: h,
        width: w,
        depth: w,
        material: { color: PLANT_POINT_COLOR },
        anchor: "bottom",
      },
    ],
  };
}

export function treeSymbolMarker(kind: "osm" | "imagery" = "imagery") {
  const color = kind === "osm" ? [0, 255, 106, 0.98] : [180, 255, 40, 0.95];
  return {
    type: "simple-marker",
    style: "circle",
    color,
    size: kind === "osm" ? 9 : 7,
    outline: { color: [8, 40, 16, 1], width: 1.5 },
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

  // Web Mercator meters → geographic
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
  const cell = 0.00005;

  const osmTrees = (osmRes.ok ? osmRes.j.trees : []) as OsmTree[];
  for (const t of osmTrees) {
    const key = `${Math.round(t.lon / cell)}_${Math.round(t.lat / cell)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    plants.push({
      lon: t.lon,
      lat: t.lat,
      kind: "osm",
      label: t.species || t.genus,
      heightM: t.heightM,
    });
  }

  const detected = (imgRes.ok ? imgRes.j.plants : []) as Array<{
    lon: number;
    lat: number;
    score: number;
  }>;
  for (const p of detected) {
    const key = `${Math.round(p.lon / cell)}_${Math.round(p.lat / cell)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    plants.push({
      lon: p.lon,
      lat: p.lat,
      kind: "imagery",
      score: p.score,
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

export function buildTreeGraphicsLayer(opts: {
  arc: Record<string, ArcAny>;
  plants: PlantPoint[];
  use3d: boolean;
}): ArcAny {
  const { arc, plants, use3d } = opts;
  const graphics = plants.map(
    (t) =>
      new arc.Graphic({
        geometry: {
          type: "point",
          longitude: t.lon,
          latitude: t.lat,
        },
        attributes: {
          kind: t.kind,
          label: t.label,
          height_m: t.heightM,
          score: t.score,
        },
        symbol: use3d && t.kind === "osm"
          ? treeSymbol3d(t.heightM)
          : treeSymbolMarker(t.kind),
      }),
  );

  return new arc.GraphicsLayer({
    title: "Individual plants",
    listMode: "hide",
    elevationInfo: { mode: "on-the-ground" },
    graphics,
  });
}
