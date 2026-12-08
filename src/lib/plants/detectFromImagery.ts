/**
 * Detect individual plant canopies from Esri World Imagery.
 * Dense coverage: local dark-green peaks + fill-in sampling so isolated
 * trees are not skipped. Each plant gets a closed canopy ring.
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

/**
 * Qatar arid imagery: trees are dark olive / dark-green discs on sand or lawn.
 * Prefer darkness + mild green over bright lawn alone.
 */
function vegScore(r: number, g: number, b: number) {
  if (b > g + 22 && b > 95) return -1; // water
  if (r > 185 && g > 165 && b > 150) return -1; // bright concrete
  const mean = (r + g + b) / 3;
  if (Math.abs(r - g) < 10 && Math.abs(g - b) < 10 && mean > 145) return -1; // gray road

  const sum = r + g + b + 1;
  const exg = (2 * g - r - b) / sum;
  const darkness = 1 - sum / (255 * 3);

  // Dark canopy / olive shrub typical of Doha street trees.
  const darkCanopy =
    mean < 125 && g >= r - 12 && g >= b - 8 && b < 150 && darkness > 0.32;
  const mildGreen = exg > 0.015 && mean < 160;
  const olive =
    g > 35 && r > 25 && b < g + 12 && darkness > 0.25 && exg > -0.04 && mean < 145;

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
  const lon = nw.lon + ((se.lon - nw.lon) * (px + 0.5)) / tileSize;
  const lat = nw.lat + ((se.lat - nw.lat) * (py + 0.5)) / tileSize;
  return { lon, lat };
}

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
): { ring: [number, number][]; radiusM: number; lon: number; lat: number } {
  // Stay on the dark disc — do not bleed into surrounding lawn.
  const thresh = Math.max(minScore * 0.55, peakScore * 0.55);
  const maxPx = Math.max(3, Math.round(6.5 / mpp));
  const rays = 16;
  const edgePts: { x: number; y: number; r: number }[] = [];

  for (let i = 0; i < rays; i++) {
    const ang = (i / rays) * Math.PI * 2;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    let lastGood = 1.0;
    for (let step = 1; step <= maxPx; step++) {
      const x = Math.round(peakX + dx * step);
      const y = Math.round(peakY + dy * step);
      if (x < 0 || y < 0 || x >= w || y >= h) break;
      const s = scores[y * w + x]!;
      if (s < thresh) break;
      lastGood = step + 0.2;
    }
    edgePts.push({
      x: peakX + dx * lastGood,
      y: peakY + dy * lastGood,
      r: lastGood,
    });
  }

  const avgR = edgePts.reduce((a, p) => a + p.r, 0) / edgePts.length;
  const c = pixelToLonLat(peakX, peakY, tx, ty, zoom, tileSize);

  // Plant-scale canopies only (street tree / shrub), never lawn blobs.
  const minRm = 1.8;
  const maxRm = 6.2;
  const radiusM = clamp(avgR * mpp, minRm, maxRm);
  if (avgR < 1.5 || avgR * mpp > 7) {
    return {
      ring: circleRing(c.lon, c.lat, radiusM, 12),
      radiusM,
      lon: c.lon,
      lat: c.lat,
    };
  }

  const ring: [number, number][] = edgePts.map((p) => {
    const ll = pixelToLonLat(p.x, p.y, tx, ty, zoom, tileSize);
    return [ll.lon, ll.lat] as [number, number];
  });
  ring.push(ring[0]!);
  return { ring, radiusM, lon: c.lon, lat: c.lat };
}

type Peak = {
  lon: number;
  lat: number;
  score: number;
  ring: [number, number][];
  radiusM: number;
};

function collectPeaksOnTile(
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
): Peak[] {
  const peaks: Peak[] = [];
  // Tighter NMS (~1.2–1.6 m) so adjacent street trees stay separate.
  const nms = 3;
  const candidates: { x: number; y: number; score: number }[] = [];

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
      candidates.push({ x, y, score: s });
    }
  }

  candidates.sort((a, b) => b.score - a.score);

  // Fill-in: also sample strong vegetation every ~stride px if not near a peak.
  // Catches trees that are not local maxima (plateaus / flattened imagery).
  const stride = 5;
  const occupied = new Uint8Array(w * h);
  const markRadius = 4;
  const mark = (cx: number, cy: number) => {
    for (let dy = -markRadius; dy <= markRadius; dy++) {
      for (let dx = -markRadius; dx <= markRadius; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        occupied[y * w + x] = 1;
      }
    }
  };

  for (const p of candidates.slice(0, 420)) {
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
    mark(p.x, p.y);
  }

  const fillMin = minScore * 0.85;
  for (let y = stride; y < h - stride; y += stride) {
    for (let x = stride; x < w - stride; x += stride) {
      const i = y * w + x;
      if (occupied[i]) continue;
      const s = scores[i]!;
      if (s < fillMin) continue;
      // Prefer darker center than immediate ring (tree disc vs flat lawn).
      let ringMean = 0;
      let n = 0;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (dx === 0 && dy === 0) continue;
          ringMean += scores[(y + dy) * w + (x + dx)]!;
          n++;
        }
      }
      ringMean /= n;
      if (s + 0.04 < ringMean) continue;

      const traced = traceCanopyRing(
        scores,
        w,
        h,
        x,
        y,
        s,
        minScore,
        tx,
        ty,
        zoom,
        tileSize,
        mpp,
      );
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
        score: s * 0.92,
        ring: traced.ring,
        radiusM: traced.radiusM,
      });
      mark(x, y);
    }
  }

  return peaks;
}

/**
 * Detect plant canopies in a geographic bbox.
 * Covers the full bbox tile set (capped) so edge trees are not dropped.
 */
export async function detectPlantsFromImagery(
  bbox: BBox,
  opts?: { zoom?: number; limit?: number; minScore?: number },
): Promise<DetectedPlant[]> {
  const spanDeg = Math.max(bbox.east - bbox.west, bbox.north - bbox.south);
  // Finer tiles when the view is tight — more plants resolved.
  const zoom = opts?.zoom ?? (spanDeg < 0.012 ? 19 : 18);
  const limit = opts?.limit ?? 4000;
  const minScore = opts?.minScore ?? 0.08;

  const tl = lonLatToTile(bbox.west, bbox.north, zoom);
  const br = lonLatToTile(bbox.east, bbox.south, zoom);
  const x0 = Math.min(tl.x, br.x);
  const x1 = Math.max(tl.x, br.x);
  const y0 = Math.min(tl.y, br.y);
  const y1 = Math.max(tl.y, br.y);

  // Cover the view — previously maxSpan=3 left most of the map untraced.
  const maxTiles = 64;
  let xa = x0;
  let xb = x1;
  let ya = y0;
  let yb = y1;
  const tilesX = xb - xa + 1;
  const tilesY = yb - ya + 1;
  if (tilesX * tilesY > maxTiles) {
    const cx = Math.floor((xa + xb) / 2);
    const cy = Math.floor((ya + yb) / 2);
    const half = Math.floor(Math.sqrt(maxTiles) / 2);
    xa = Math.max(x0, cx - half);
    xb = Math.min(x1, cx + half);
    ya = Math.max(y0, cy - half);
    yb = Math.min(y1, cy + half);
  }

  const tileSize = 256;
  const midLat = (bbox.south + bbox.north) / 2;
  const mpp = metersPerPixel(midLat, zoom);
  const peaks: Peak[] = [];

  const jobs: { tx: number; ty: number }[] = [];
  for (let ty = ya; ty <= yb; ty++) {
    for (let tx = xa; tx <= xb; tx++) {
      jobs.push({ tx, ty });
    }
  }

  // Fetch tiles in small parallel batches.
  const batch = 6;
  for (let i = 0; i < jobs.length; i += batch) {
    const slice = jobs.slice(i, i + batch);
    const buffers = await Promise.all(
      slice.map(({ tx, ty }) => fetchTile(zoom, tx, ty)),
    );
    for (let j = 0; j < slice.length; j++) {
      const buf = buffers[j];
      if (!buf) continue;
      const { tx, ty } = slice[j]!;
      const { data, info } = await sharp(buf)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const w = info.width;
      const h = info.height;
      const channels = info.channels;
      const scores = new Float32Array(w * h);
      for (let p = 0; p < w * h; p++) {
        const o = p * channels;
        scores[p] = vegScore(data[o]!, data[o + 1]!, data[o + 2]!);
      }
      peaks.push(
        ...collectPeaksOnTile(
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
        ),
      );
    }
  }

  peaks.sort((a, b) => b.score - a.score);
  const kept: DetectedPlant[] = [];
  // ~4 m cells — denser than before so neighbouring trees stay distinct.
  const cell = 0.000035;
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
