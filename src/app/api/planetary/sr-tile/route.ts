import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { requireEarthnaReader } from "@/lib/auth/access";
import {
  fuseGuidedSfimHpa,
  harmonizeThematicOverlay,
} from "@/lib/planetary/guidedSfimHpa";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

const PC_HOST = "https://planetarycomputer.microsoft.com";

/** Avoid hammering Supabase on every map tile (ArcGIS fires dozens in parallel). */
const authCache = new Map<string, { ok: boolean; reason?: string; exp: number }>();
const AUTH_TTL_MS = 90_000;

function authCacheKey(req: NextRequest) {
  const raw =
    req.cookies
      .getAll()
      .map((c) => `${c.name}=${c.value.slice(0, 24)}`)
      .join("|") || "anon";
  return raw.slice(0, 240);
}

async function requireReaderCached(req: NextRequest) {
  const key = authCacheKey(req);
  const hit = authCache.get(key);
  if (hit && hit.exp > Date.now()) {
    return hit.ok
      ? ({ ok: true as const })
      : ({ ok: false as const, reason: (hit.reason || "forbidden") as "unauthenticated" | "forbidden" });
  }
  const gate = await requireEarthnaReader();
  authCache.set(key, {
    ok: gate.ok,
    reason: gate.ok ? undefined : gate.reason,
    exp: Date.now() + AUTH_TTL_MS,
  });
  // Bound cache size
  if (authCache.size > 200) {
    const now = Date.now();
    for (const [k, v] of authCache) {
      if (v.exp < now) authCache.delete(k);
    }
  }
  return gate;
}

function esriTileUrl(z: number, x: number, y: number) {
  return `https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
}

function fillTemplate(tpl: string, z: number, x: number, y: number) {
  return tpl
    .replaceAll("{z}", String(z))
    .replaceAll("{x}", String(x))
    .replaceAll("{y}", String(y))
    .replaceAll("{level}", String(z))
    .replaceAll("{col}", String(x))
    .replaceAll("{row}", String(y));
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchBytesOnce(url: string): Promise<{ buf: Buffer | null; status: number }> {
  try {
    const res = await fetch(url, {
      headers: { Accept: "image/*,*/*" },
      signal: AbortSignal.timeout(12_000),
      cache: "no-store",
    });
    if (!res.ok) return { buf: null, status: res.status };
    return { buf: Buffer.from(await res.arrayBuffer()), status: res.status };
  } catch {
    return { buf: null, status: 0 };
  }
}

async function fetchBytesRetry(url: string, attempts = 3): Promise<Buffer | null> {
  for (let i = 0; i < attempts; i++) {
    const { buf, status } = await fetchBytesOnce(url);
    if (buf) return buf;
    // Retry transient PC / network failures
    if (status === 404 || status === 400) return null;
    await sleep(60 * (i + 1) + Math.random() * 40);
  }
  return null;
}

/** When a high-z PC tile 500s, upscale the parent mosaic tile quadrant. */
async function fetchPcWithParentFallback(
  tpl: string,
  z: number,
  x: number,
  y: number,
): Promise<Buffer | null> {
  const direct = await fetchBytesRetry(fillTemplate(tpl, z, x, y), 3);
  if (direct) return direct;

  for (let dz = 1; dz <= 2 && z - dz >= 8; dz++) {
    const pz = z - dz;
    const scale = 2 ** dz;
    const px = Math.floor(x / scale);
    const py = Math.floor(y / scale);
    const parent = await fetchBytesRetry(fillTemplate(tpl, pz, px, py), 2);
    if (!parent) continue;
    try {
      const parentSize = 256;
      const cell = parentSize / scale;
      const left = Math.floor((x % scale) * cell);
      const top = Math.floor((y % scale) * cell);
      return await sharp(parent)
        .resize(parentSize, parentSize, { fit: "fill" })
        .extract({
          left: Math.min(parentSize - cell, Math.max(0, left)),
          top: Math.min(parentSize - cell, Math.max(0, top)),
          width: Math.max(1, Math.floor(cell)),
          height: Math.max(1, Math.floor(cell)),
        })
        .resize(256, 256, { kernel: sharp.kernel.cubic })
        .jpeg({ quality: 85 })
        .toBuffer();
    } catch {
      /* try next parent */
    }
  }
  return null;
}

function jpegResponse(buf: Buffer, sr: string, maxAge = 3600) {
  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": `public, max-age=${maxAge}, stale-while-revalidate=86400`,
      "X-Growa-SR": sr,
    },
  });
}

/** Solid soft-gray tile — never leave ArcGIS with 204 / empty rectangle. */
async function placeholderTile() {
  return sharp({
    create: {
      width: 256,
      height: 256,
      channels: 3,
      background: { r: 232, g: 228, b: 220 },
    },
  })
    .jpeg({ quality: 70 })
    .toBuffer();
}

function resolvePcTemplate(sp: URLSearchParams): string | null {
  const pcTpl = sp.get("pc");
  if (pcTpl) {
    try {
      return decodeURIComponent(pcTpl);
    } catch {
      return null;
    }
  }
  // Short form: sid + optional q (avoids huge WebTileLayer URLs that drop tiles)
  const sid = sp.get("sid");
  if (!sid || !/^[a-zA-Z0-9._-]+$/.test(sid)) return null;
  const q = sp.get("q") || "";
  const qs = q ? (q.startsWith("?") ? q : `?${q}`) : "";
  return `${PC_HOST}/api/data/v1/mosaic/${sid}/tiles/WebMercatorQuad/{z}/{x}/{y}${qs}`;
}

/**
 * Growa SR / harmonization tile proxy.
 *
 * mode=truecolor | thematic
 * Pass either `pc` (full template) or short `sid` + `q`.
 */
export async function GET(req: NextRequest) {
  const gate = await requireReaderCached(req);
  if (!gate.ok) {
    // Still return an image so the map does not show empty rectangles on auth glitches.
    const ph = await placeholderTile();
    return jpegResponse(ph, "auth-placeholder", 30);
  }

  const sp = req.nextUrl.searchParams;
  const z = Number(sp.get("z"));
  const x = Number(sp.get("x"));
  const y = Number(sp.get("y"));
  const mode = (sp.get("mode") || "truecolor").toLowerCase();
  const tpl = resolvePcTemplate(sp);

  if (
    !Number.isFinite(z) ||
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !tpl ||
    z < 0 ||
    z > 22
  ) {
    const ph = await placeholderTile();
    return jpegResponse(ph, "bad-request", 60);
  }

  if (!tpl.startsWith(`${PC_HOST}/`)) {
    const ph = await placeholderTile();
    return jpegResponse(ph, "host-blocked", 60);
  }

  const [esriBuf, pcBuf] = await Promise.all([
    fetchBytesRetry(esriTileUrl(z, x, y), 2),
    fetchPcWithParentFallback(tpl, z, x, y),
  ]);

  if (!esriBuf && !pcBuf) {
    return jpegResponse(await placeholderTile(), "empty-fallback", 120);
  }
  if (!pcBuf && esriBuf) {
    return jpegResponse(
      await sharp(esriBuf).resize(256, 256).jpeg({ quality: 82 }).toBuffer(),
      "esri-only",
    );
  }
  if (!esriBuf && pcBuf) {
    if (mode === "thematic") {
      return jpegResponse(
        await sharp(pcBuf)
          .resize(256, 256, { kernel: sharp.kernel.cubic })
          .blur(2.8)
          .jpeg({ quality: 85 })
          .toBuffer(),
        "thematic-blur-only",
      );
    }
    return jpegResponse(
      await sharp(pcBuf).resize(256, 256).jpeg({ quality: 82 }).toBuffer(),
      "pc-only",
    );
  }

  try {
    const size = 256;
    const pcPipeline =
      mode === "thematic"
        ? sharp(pcBuf!)
            .resize(size, size, { kernel: sharp.kernel.cubic })
            .blur(1.6)
            .ensureAlpha()
            .raw()
        : sharp(pcBuf!).resize(size, size).ensureAlpha().raw();

    const [esriRaw, pcRaw] = await Promise.all([
      sharp(esriBuf!).resize(size, size).ensureAlpha().raw().toBuffer(),
      pcPipeline.toBuffer(),
    ]);

    const fused =
      mode === "thematic"
        ? harmonizeThematicOverlay(esriRaw, pcRaw, size, size, {
            preBlurSigma: z >= 15 ? 9 : z >= 13 ? 7 : 5,
            guidedRadius: z >= 15 ? 10 : 8,
          })
        : fuseGuidedSfimHpa(esriRaw, pcRaw, size, size);

    return jpegResponse(
      await sharp(fused, { raw: { width: size, height: size, channels: 3 } })
        .jpeg({ quality: 85 })
        .toBuffer(),
      mode === "thematic" ? "thematic-guided-smooth" : "guided-sfim-hpa",
    );
  } catch (err) {
    console.error("sr-tile fuse failed", err);
    try {
      return jpegResponse(
        await sharp(pcBuf!).resize(256, 256).jpeg({ quality: 82 }).toBuffer(),
        "fuse-fallback-pc",
        600,
      );
    } catch {
      return jpegResponse(await placeholderTile(), "fuse-fallback-ph", 120);
    }
  }
}
