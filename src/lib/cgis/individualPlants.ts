/**
 * Individual plants are not in CGIS vegetation polygons.
 * Load OSM tree points for the current view and draw them as 3D plant markers.
 */

import type { OsmTree } from "@/lib/osm/trees";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ArcAny = any;

export const PLANT_POINT_COLOR = "#00FF6A";

export function treeSymbol3d(heightM: number | null) {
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

/** Simpler high-contrast point used when 3D object symbols are too heavy. */
export function treeSymbolMarker() {
  return {
    type: "simple-marker",
    style: "circle",
    color: [0, 255, 106, 0.95],
    size: 8,
    outline: { color: [8, 40, 16, 1], width: 1.4 },
  };
}

export async function fetchTreesForExtent(extent: {
  xmin: number;
  ymin: number;
  xmax: number;
  ymax: number;
}): Promise<{ trees: OsmTree[]; note?: string; error?: string }> {
  const params = new URLSearchParams({
    west: String(extent.xmin),
    south: String(extent.ymin),
    east: String(extent.xmax),
    north: String(extent.ymax),
  });
  const res = await fetch(`/api/osm/trees?${params.toString()}`, { cache: "no-store" });
  const json = await res.json();
  if (!res.ok) {
    return { trees: [], error: json.error || "tree fetch failed" };
  }
  return { trees: json.trees ?? [], note: json.note };
}

export function buildTreeGraphicsLayer(opts: {
  arc: Record<string, ArcAny>;
  trees: OsmTree[];
  use3d: boolean;
}): ArcAny {
  const { arc, trees, use3d } = opts;
  const graphics = trees.map(
    (t) =>
      new arc.Graphic({
        geometry: {
          type: "point",
          longitude: t.lon,
          latitude: t.lat,
        },
        attributes: {
          osm_id: t.id,
          species: t.species,
          genus: t.genus,
          height_m: t.heightM,
        },
        symbol: use3d ? treeSymbol3d(t.heightM) : treeSymbolMarker(),
      }),
  );

  return new arc.GraphicsLayer({
    title: "Individual plants (OSM trees)",
    listMode: "hide",
    elevationInfo: { mode: "on-the-ground" },
    graphics,
  });
}
