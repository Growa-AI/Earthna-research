/** Individual trees from OpenStreetMap (CGIS has no plant-point inventory). */

export type OsmTree = {
  id: number;
  lon: number;
  lat: number;
  species: string | null;
  genus: string | null;
  heightM: number | null;
  diameterM: number | null;
};

export type BBox = {
  west: number;
  south: number;
  east: number;
  north: number;
};

const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

/** Keep queries small enough for Overpass public mirrors. */
export function clampTreeBbox(bbox: BBox, maxDeg = 0.12): BBox {
  const midLon = (bbox.west + bbox.east) / 2;
  const midLat = (bbox.south + bbox.north) / 2;
  const halfLon = Math.min(maxDeg / 2, Math.max(0.01, (bbox.east - bbox.west) / 2));
  const halfLat = Math.min(maxDeg / 2, Math.max(0.01, (bbox.north - bbox.south) / 2));
  return {
    west: midLon - halfLon,
    east: midLon + halfLon,
    south: midLat - halfLat,
    north: midLat + halfLat,
  };
}

function parseNum(v: string | undefined): number | null {
  if (!v) return null;
  const n = Number.parseFloat(v);
  return Number.isFinite(n) ? n : null;
}

export async function fetchOsmTrees(bbox: BBox, signal?: AbortSignal): Promise<OsmTree[]> {
  const b = clampTreeBbox(bbox);
  const query = `
[out:json][timeout:28];
(
  node["natural"="tree"](${b.south},${b.west},${b.north},${b.east});
  node["natural"="tree_row"](${b.south},${b.west},${b.north},${b.east});
);
out body;
`.trim();

  let lastErr: Error | null = null;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
          Accept: "application/json",
          "User-Agent": "GrowaCityView/0.1 (earthna vegetation)",
        },
        body: `data=${encodeURIComponent(query)}`,
        signal,
        cache: "no-store",
      });
      if (!res.ok) {
        lastErr = new Error(`Overpass HTTP ${res.status}`);
        continue;
      }
      const json = (await res.json()) as {
        elements?: Array<{
          type: string;
          id: number;
          lon?: number;
          lat?: number;
          tags?: Record<string, string>;
        }>;
      };
      const trees: OsmTree[] = [];
      for (const el of json.elements ?? []) {
        if (el.type !== "node" || el.lon == null || el.lat == null) continue;
        const tags = el.tags ?? {};
        trees.push({
          id: el.id,
          lon: el.lon,
          lat: el.lat,
          species: tags.species || tags["species:en"] || null,
          genus: tags.genus || null,
          heightM: parseNum(tags.height),
          diameterM: parseNum(tags.diameter_crown || tags.circumference),
        });
      }
      return trees;
    } catch (err) {
      if (signal?.aborted) throw err;
      lastErr = err instanceof Error ? err : new Error("Overpass failed");
    }
  }
  throw lastErr ?? new Error("Overpass unavailable");
}
