/**
 * Fast individual plant canopy detection from Esri World Imagery.
 * Tuned for Vercel ≤20s: few tiles, peak-only, compact circle rings.
 */

import sharp from "sharp";
import { circleRing } from "@/lib/plants/geometry";

export type DetectedPlant = {
  lon: number;
  lat: number;
  score: number;
  source: "imagery";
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
      signal: AbortSignal.timeout(6_000),
      cache: "force-cache",
    });
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  } catch {
    return null;
  }
}

/** True for open gulf / coastal turquoise / marina water — never a plant. */
function isWaterRgb(r: number, g: number, b: number) {
  const mean = (r + g + b) / 3;
  if (b > g + 12 && b > r + 18 && b > 70) return true; // blue-dominant sea
  if (b > 90 && g > 70 && b >= g - 5 && b > r + 10 && mean < 180) return true; // turquoise
  if (mean < 55 && b >= g && b >= r - 5) return true; // dark water
  return false;
}

/** Dark olive / green canopy score for arid Qatar imagery. */
function vegScore(r: number, g: number, b: number) {
  if (isWaterRgb(r, g, b)) return -1;
  if (r > 185 && g > 165 && b > 150) return -1;
  const mean = (r + g + b) / 3;
  if (Math.abs(r - g) < 10 && Math.abs(g - b) < 10 && mean > 145) return -1;

  const sum = r + g + b + 1;
  const exg = (2 * g - r - b) / sum;
  const darkness = 1 - sum / (255 * 3);
  // Require green ≥ blue so sea pixels never score as canopy.
  if (b > g + 6) return -1;
  const darkCanopy =
    mean < 125 && g >= r - 12 && g >= b - 8 && b < 140 && darkness > 0.32;
  const mildGreen = exg > 0.015 && mean < 160 && g >= b;
  const olive =
    g > 35 && r > 25 && b < g + 8 && darkness > 0.25 && exg > -0.04 && mean < 145;
  if (!darkCanopy && !mildGreen && !olive) return -1;

  return (
    Math.max(0, exg) * 1.05 +
    darkness * 0.95 +
    (darkCanopy ? 0.35 : 0) +
    (olive ? 0.18 : 0) +
    (mildGreen ? 0.08 : 0)
  );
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
  return {
    lon: nw.lon + ((se.lon - nw.lon) * (px + 0.5)) / tileSize,
    lat: nw.lat + ((se.lat - nw.lat) * (py + 0.5)) / tileSize,
  };
}

/** Estimate canopy radius from a few radial samples (cheap). */
function estimateRadiusM(
  scores: Float32Array,
  w: number,
  h: number,
  peakX: number,
  peakY: number,
  peakScore: number,
  minScore: number,
  mpp: number,
) {
  const thresh = Math.max(minScore * 0.55, peakScore * 0.55);
  const maxPx = Math.max(3, Math.round(6 / mpp));
  let sum = 0;
  const rays = 8;
  for (let i = 0; i < rays; i++) {
    const ang = (i / rays) * Math.PI * 2;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    let last = 1;
    for (let step = 1; step <= maxPx; step++) {
      const x = Math.round(peakX + dx * step);
      const y = Math.round(peakY + dy * step);
      if (x < 0 || y < 0 || x >= w || y >= h) break;
      if (scores[y * w + x]! < thresh) break;
      last = step;
    }
    sum += last;
  }
  return clamp((sum / rays) * mpp, 1.8, 5.8);
}

type Peak = {
  lon: number;
  lat: number;
  score: number;
  radiusM: number;
};

function peaksOnTile(
  scores: Float32Array,
  w: number,
  h: number,
  tx: number,
  ty: number,
  zoom: number,
  tileSize: number,
  mpp: number,
  minScore: number,
  bbox: BBox,
  perTileCap: number,
): Peak[] {
  const nms = 3;
  const candidates: { x: number; y: number; score: number }[] = [];

  // Stride-2 scan — ~4× faster, still finds street-tree discs.
  for (let y = nms; y < h - nms; y += 2) {
    for (let x = nms; x < w - nms; x += 2) {
      const s = scores[y * w + x]!;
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
      if (isMax) candidates.push({ x, y, score: s });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const out: Peak[] = [];
  const cell = Math.max(3, Math.round(4 / mpp));
  const used = new Set<string>();

  for (const p of candidates) {
    if (out.length >= perTileCap) break;
    const key = `${Math.round(p.x / cell)}_${Math.round(p.y / cell)}`;
    if (used.has(key)) continue;
    used.add(key);
    const ll = pixelToLonLat(p.x, p.y, tx, ty, zoom, tileSize);
    if (
      ll.lon < bbox.west ||
      ll.lon > bbox.east ||
      ll.lat < bbox.south ||
      ll.lat > bbox.north
    ) {
      continue;
    }
    out.push({
      lon: ll.lon,
      lat: ll.lat,
      score: p.score,
      radiusM: estimateRadiusM(scores, w, h, p.x, p.y, p.score, minScore, mpp),
    });
  }
  return out;
}

export async function detectPlantsFromImagery(
  bbox: BBox,
  opts?: { zoom?: number; limit?: number; minScore?: number; deadlineMs?: number },
): Promise<DetectedPlant[]> {
  const started = Date.now();
  const deadlineMs = opts?.deadlineMs ?? 14_000;
  const spanDeg = Math.max(bbox.east - bbox.west, bbox.north - bbox.south);
  const zoom = opts?.zoom ?? (spanDeg < 0.01 ? 19 : 18);
  const limit = opts?.limit ?? 1800;
  const minScore = opts?.minScore ?? 0.09;

  const tl = lonLatToTile(bbox.west, bbox.north, zoom);
  const br = lonLatToTile(bbox.east, bbox.south, zoom);
  const x0 = Math.min(tl.x, br.x);
  const x1 = Math.max(tl.x, br.x);
  const y0 = Math.min(tl.y, br.y);
  const y1 = Math.max(tl.y, br.y);

  // Hard cap for serverless latency (≤ ~5×5 tiles).
  const maxTiles = 25;
  let xa = x0;
  let xb = x1;
  let ya = y0;
  let yb = y1;
  if ((xb - xa + 1) * (yb - ya + 1) > maxTiles) {
    const cx = Math.floor((xa + xb) / 2);
    const cy = Math.floor((ya + yb) / 2);
    const half = Math.floor(Math.sqrt(maxTiles) / 2);
    xa = Math.max(x0, cx - half);
    xb = Math.min(x1, cx + half);
    ya = Math.max(y0, cy - half);
    yb = Math.min(y1, cy + half);
  }

  const tileSize = 256;
  const mpp = metersPerPixel((bbox.south + bbox.north) / 2, zoom);
  const jobs: { tx: number; ty: number }[] = [];
  for (let ty = ya; ty <= yb; ty++) {
    for (let tx = xa; tx <= xb; tx++) jobs.push({ tx, ty });
  }

  const peaks: Peak[] = [];
  const perTileCap = Math.max(80, Math.ceil(limit / Math.max(1, jobs.length)) + 40);
  const batch = 5;

  for (let i = 0; i < jobs.length; i += batch) {
    if (Date.now() - started > deadlineMs) break;
    if (peaks.length >= limit * 2) break;

    const slice = jobs.slice(i, i + batch);
    const buffers = await Promise.all(
      slice.map(({ tx, ty }) => fetchTile(zoom, tx, ty)),
    );

    for (let j = 0; j < slice.length; j++) {
      if (Date.now() - started > deadlineMs) break;
      const buf = buffers[j];
      if (!buf) continue;
      const { tx, ty } = slice[j]!;
      const { data, info } = await sharp(buf)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const w = info.width;
      const h = info.height;
      const ch = info.channels;
      const scores = new Float32Array(w * h);
      for (let p = 0; p < w * h; p++) {
        const o = p * ch;
        scores[p] = vegScore(data[o]!, data[o + 1]!, data[o + 2]!);
      }
      peaks.push(
        ...peaksOnTile(
          scores,
          w,
          h,
          tx,
          ty,
          zoom,
          tileSize,
          mpp,
          minScore,
          bbox,
          perTileCap,
        ),
      );
    }
  }

  peaks.sort((a, b) => b.score - a.score);
  const kept: DetectedPlant[] = [];
  const cell = 0.00004;
  const occupied = new Set<string>();
  for (const p of peaks) {
    const key = `${Math.round(p.lon / cell)}_${Math.round(p.lat / cell)}`;
    if (occupied.has(key)) continue;
    occupied.add(key);
    // Compact 10-point circle — still a canopy polygon, tiny JSON.
    kept.push({
      lon: p.lon,
      lat: p.lat,
      score: p.score,
      source: "imagery",
      ring: circleRing(p.lon, p.lat, p.radiusM, 10),
      radiusM: p.radiusM,
    });
    if (kept.length >= limit) break;
  }
  return kept;
}
