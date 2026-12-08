/**
 * Detect individual plant-like canopy spots from Esri World Imagery.
 * CGIS vegetation is area polygons; OSM trees are sparse in Qatar — this
 * recovers entity-level points visible in the satellite photo.
 */

import sharp from "sharp";

export type DetectedPlant = {
  lon: number;
  lat: number;
  score: number;
  source: "imagery";
};

export type BBox = { west: number; south: number; east: number; north: number };

function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n));
}

/** Web-mercator tile helpers (EPSG:3857 → XYZ). */
function lonLatToTile(lon: number, lat: number, z: number) {
  const n = 2 ** z;
  const x = Math.floor(((lon + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n,
  );
  return { x: clamp(x, 0, n - 1), y: clamp(y, 0, n - 1) };
}

function tileToLonLat(x: number, y: number, z: number) {
  const n = 2 ** z;
  const lon = (x / n) * 360 - 180;
  const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n)));
  const lat = (latRad * 180) / Math.PI;
  return { lon, lat };
}

function esriUrl(z: number, x: number, y: number) {
  return `https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
}

async function fetchTile(z: number, x: number, y: number): Promise<Buffer | null> {
  try {
    const res = await fetch(esriUrl(z, x, y), {
      headers: { Accept: "image/*" },
      signal: AbortSignal.timeout(12_000),
      cache: "force-cache",
    });
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  } catch {
    return null;
  }
}

/** Green vegetation score in arid Qatar imagery (trees are dark-green spots). */
function vegScore(r: number, g: number, b: number) {
  // Prefer green over red/brown desert; reject water-ish blues and bright sand.
  const sum = r + g + b + 1;
  const greenness = (2 * g - r - b) / sum;
  const darkness = 1 - sum / (255 * 3);
  const notBlue = b < g + 18 && b < 170;
  const notSand = !(r > 140 && g > 110 && b < 100 && Math.abs(r - g) < 35);
  if (!notBlue || !notSand) return -1;
  return greenness * 1.35 + darkness * 0.55;
}

/**
 * Detect canopy peaks in a geographic bbox.
 * Returns up to `limit` points sorted by score.
 */
export async function detectPlantsFromImagery(
  bbox: BBox,
  opts?: { zoom?: number; limit?: number; minScore?: number },
): Promise<DetectedPlant[]> {
  const zoom = opts?.zoom ?? 18;
  const limit = opts?.limit ?? 1800;
  const minScore = opts?.minScore ?? 0.12;

  const tl = lonLatToTile(bbox.west, bbox.north, zoom);
  const br = lonLatToTile(bbox.east, bbox.south, zoom);
  const x0 = Math.min(tl.x, br.x);
  const x1 = Math.max(tl.x, br.x);
  const y0 = Math.min(tl.y, br.y);
  const y1 = Math.max(tl.y, br.y);

  // Cap tile fan-out (max ~4×4 = 16 tiles).
  const maxSpan = 3;
  const cx = Math.floor((x0 + x1) / 2);
  const cy = Math.floor((y0 + y1) / 2);
  const xa = Math.max(x0, cx - maxSpan);
  const xb = Math.min(x1, cx + maxSpan);
  const ya = Math.max(y0, cy - maxSpan);
  const yb = Math.min(y1, cy + maxSpan);

  type Peak = { lon: number; lat: number; score: number };
  const peaks: Peak[] = [];
  const tileSize = 256;
  // Non-max suppression radius in pixels (~8–12 m at z18).
  const nms = 5;

  for (let ty = ya; ty <= yb; ty++) {
    for (let tx = xa; tx <= xb; tx++) {
      const buf = await fetchTile(zoom, tx, ty);
      if (!buf) continue;
      const { data, info } = await sharp(buf)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const w = info.width;
      const h = info.height;
      const channels = info.channels;
      const scores = new Float32Array(w * h);

      for (let i = 0; i < w * h; i++) {
        const o = i * channels;
        scores[i] = vegScore(data[o]!, data[o + 1]!, data[o + 2]!);
      }

      const local: Peak[] = [];
      for (let y = nms; y < h - nms; y++) {
        for (let x = nms; x < w - nms; x++) {
          const i = y * w + x;
          const s = scores[i]!;
          if (s < minScore) continue;
          let isMax = true;
          for (let dy = -nms; dy <= nms && isMax; dy++) {
            for (let dx = -nms; dx <= nms; dx++) {
              if (dx === 0 && dy === 0) continue;
              if (scores[(y + dy) * w + (x + dx)]! > s) {
                isMax = false;
                break;
              }
            }
          }
          if (!isMax) continue;
          // Pixel → lon/lat within this tile.
          const nw = tileToLonLat(tx, ty, zoom);
          const se = tileToLonLat(tx + 1, ty + 1, zoom);
          const lon = nw.lon + ((se.lon - nw.lon) * (x + 0.5)) / tileSize;
          const lat = nw.lat + ((se.lat - nw.lat) * (y + 0.5)) / tileSize;
          if (lon < bbox.west || lon > bbox.east || lat < bbox.south || lat > bbox.north) {
            continue;
          }
          local.push({ lon, lat, score: s });
        }
      }
      // Keep strongest peaks per tile.
      local.sort((a, b) => b.score - a.score);
      peaks.push(...local.slice(0, 220));
    }
  }

  peaks.sort((a, b) => b.score - a.score);
  // Global NMS in degrees (~6–8 m).
  const kept: DetectedPlant[] = [];
  const cell = 0.00007;
  const occupied = new Set<string>();
  for (const p of peaks) {
    const key = `${Math.round(p.lon / cell)}_${Math.round(p.lat / cell)}`;
    if (occupied.has(key)) continue;
    occupied.add(key);
    kept.push({ lon: p.lon, lat: p.lat, score: p.score, source: "imagery" });
    if (kept.length >= limit) break;
  }
  return kept;
}
