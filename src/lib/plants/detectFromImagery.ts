/**
 * Detect individual plant canopies from Esri World Imagery.
 * Returns a closed lon/lat ring per plant — not CGIS area blobs, not points.
 */

import sharp from "sharp";
import { circleRing } from "@/lib/plants/geometry";

export type DetectedPlant = {
  lon: number;
  lat: number;
  score: number;
  source: "imagery";
  /** Closed canopy ring [lon, lat][] (first point repeated at end). */
  ring: [number, number][];
  radiusM: number;
};

export type BBox = { west: number; south: number; east: number; north: number };

function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n));
}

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

/** Approximate ground meters per pixel at a latitude / zoom. */
function metersPerPixel(lat: number, z: number) {
  return (Math.cos((lat * Math.PI) / 180) * 2 * Math.PI * 6378137) / (256 * 2 ** z);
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
  const sum = r + g + b + 1;
  const greenness = (2 * g - r - b) / sum;
  const darkness = 1 - sum / (255 * 3);
  const notBlue = b < g + 18 && b < 170;
  const notSand = !(r > 140 && g > 110 && b < 100 && Math.abs(r - g) < 35);
  if (!notBlue || !notSand) return -1;
  return greenness * 1.35 + darkness * 0.55;
}

function pixelToLonLat(
  px: number,
  py: number,
  tx: number,
  ty: number,
  zoom: number,
  tileSize: number,
) {
  const nw = tileToLonLat(tx, ty, zoom);
  const se = tileToLonLat(tx + 1, ty + 1, zoom);
  const lon = nw.lon + ((se.lon - nw.lon) * (px + 0.5)) / tileSize;
  const lat = nw.lat + ((se.lat - nw.lat) * (py + 0.5)) / tileSize;
  return { lon, lat };
}

/**
 * Trace canopy outline from a peak: radial walks on the veg-score field,
 * then close into a polygon that hugs the plant (not a neighbourhood blob).
 */
function traceCanopyRing(
  scores: Float32Array,
  w: number,
  h: number,
  peakX: number,
  peakY: number,
  peakScore: number,
  minScore: number,
  tx: number,
  ty: number,
  zoom: number,
  tileSize: number,
  mpp: number,
): { ring: [number, number][]; radiusM: number; lon: number; lat: number } | null {
  const thresh = Math.max(minScore * 0.55, peakScore * 0.32);
  const maxPx = Math.max(4, Math.round(14 / mpp)); // ~14 m hard cap
  const rays = 20;
  const edgePts: { x: number; y: number; r: number }[] = [];

  for (let i = 0; i < rays; i++) {
    const ang = (i / rays) * Math.PI * 2;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    let lastGood = 1.2;
    for (let step = 1; step <= maxPx; step++) {
      const x = Math.round(peakX + dx * step);
      const y = Math.round(peakY + dy * step);
      if (x < 0 || y < 0 || x >= w || y >= h) break;
      const s = scores[y * w + x]!;
      if (s < thresh) break;
      lastGood = step + 0.35;
    }
    edgePts.push({
      x: peakX + dx * lastGood,
      y: peakY + dy * lastGood,
      r: lastGood,
    });
  }

  const avgR = edgePts.reduce((a, p) => a + p.r, 0) / edgePts.length;
  if (avgR < 1.1) return null;

  // Reject neighbourhood-scale blobs (true lawn/scrub patches) — keep plants.
  if (avgR * mpp > 12) {
    // Shrink to plant-scale circle around the peak.
    const rPx = Math.min(avgR, 8 / mpp);
    const c = pixelToLonLat(peakX, peakY, tx, ty, zoom, tileSize);
    const ring = circleRing(c.lon, c.lat, rPx * mpp, 14);
    return { ring, radiusM: rPx * mpp, lon: c.lon, lat: c.lat };
  }

  const ring: [number, number][] = edgePts.map((p) => {
    const ll = pixelToLonLat(p.x, p.y, tx, ty, zoom, tileSize);
    return [ll.lon, ll.lat] as [number, number];
  });
  ring.push(ring[0]!);

  const c = pixelToLonLat(peakX, peakY, tx, ty, zoom, tileSize);
  return { ring, radiusM: avgR * mpp, lon: c.lon, lat: c.lat };
}

/**
 * Detect plant canopies in a geographic bbox.
 * Each result carries a closed polygon ring for the canopy footprint.
 */
export async function detectPlantsFromImagery(
  bbox: BBox,
  opts?: { zoom?: number; limit?: number; minScore?: number },
): Promise<DetectedPlant[]> {
  const zoom = opts?.zoom ?? 18;
  const limit = opts?.limit ?? 1800;
  const minScore = opts?.minScore ?? 0.1;

  const tl = lonLatToTile(bbox.west, bbox.north, zoom);
  const br = lonLatToTile(bbox.east, bbox.south, zoom);
  const x0 = Math.min(tl.x, br.x);
  const x1 = Math.max(tl.x, br.x);
  const y0 = Math.min(tl.y, br.y);
  const y1 = Math.max(tl.y, br.y);

  const maxSpan = 3;
  const cx = Math.floor((x0 + x1) / 2);
  const cy = Math.floor((y0 + y1) / 2);
  const xa = Math.max(x0, cx - maxSpan);
  const xb = Math.min(x1, cx + maxSpan);
  const ya = Math.max(y0, cy - maxSpan);
  const yb = Math.min(y1, cy + maxSpan);

  type Peak = {
    lon: number;
    lat: number;
    score: number;
    ring: [number, number][];
    radiusM: number;
  };
  const peaks: Peak[] = [];
  const tileSize = 256;
  const nms = 4;
  const midLat = (bbox.south + bbox.north) / 2;
  const mpp = metersPerPixel(midLat, zoom);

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

      const local: { x: number; y: number; score: number }[] = [];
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
          local.push({ x, y, score: s });
        }
      }

      local.sort((a, b) => b.score - a.score);
      for (const p of local.slice(0, 260)) {
        const traced = traceCanopyRing(
          scores,
          w,
          h,
          p.x,
          p.y,
          p.score,
          minScore,
          tx,
          ty,
          zoom,
          tileSize,
          mpp,
        );
        if (!traced) continue;
        if (
          traced.lon < bbox.west ||
          traced.lon > bbox.east ||
          traced.lat < bbox.south ||
          traced.lat > bbox.north
        ) {
          continue;
        }
        peaks.push({
          lon: traced.lon,
          lat: traced.lat,
          score: p.score,
          ring: traced.ring,
          radiusM: traced.radiusM,
        });
      }
    }
  }

  peaks.sort((a, b) => b.score - a.score);
  const kept: DetectedPlant[] = [];
  const cell = 0.00006;
  const occupied = new Set<string>();
  for (const p of peaks) {
    const key = `${Math.round(p.lon / cell)}_${Math.round(p.lat / cell)}`;
    if (occupied.has(key)) continue;
    occupied.add(key);
    kept.push({
      lon: p.lon,
      lat: p.lat,
      score: p.score,
      source: "imagery",
      ring: p.ring,
      radiusM: p.radiusM,
    });
    if (kept.length >= limit) break;
  }
  return kept;
}
