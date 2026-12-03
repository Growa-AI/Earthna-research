import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { requireEarthnaReader } from "@/lib/auth/access";
import {
  fuseGuidedSfimHpa,
  harmonizeThematicOverlay,
} from "@/lib/planetary/guidedSfimHpa";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Esri World Imagery XYZ (level / row / col). */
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

async function fetchBytes(url: string): Promise<Buffer | null> {
  try {
    const res = await fetch(url, {
      headers: { Accept: "image/*,*/*" },
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  } catch {
    return null;
  }
}

/**
 * Growa SR / harmonization tile proxy.
 *
 * mode=truecolor (default): guided SFIM+HPA (Esri pan + PC Sentinel color)
 * mode=thematic: dissolve 10 m index pixel blocks via blur + guided filter
 *
 * Query: z,x,y + pc = URL-encoded PC tile template with {z}/{x}/{y}
 */
export async function GET(req: NextRequest) {
  const gate = await requireEarthnaReader();
  if (!gate.ok) {
    return NextResponse.json(
      { error: gate.reason },
      { status: gate.reason === "unauthenticated" ? 401 : 403 },
    );
  }

  const sp = req.nextUrl.searchParams;
  const z = Number(sp.get("z"));
  const x = Number(sp.get("x"));
  const y = Number(sp.get("y"));
  const pcTpl = sp.get("pc");
  const mode = (sp.get("mode") || "truecolor").toLowerCase();

  if (
    !Number.isFinite(z) ||
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !pcTpl ||
    z < 0 ||
    z > 22
  ) {
    return NextResponse.json({ error: "z,x,y,pc required" }, { status: 400 });
  }

  let pcUrl: string;
  try {
    pcUrl = fillTemplate(decodeURIComponent(pcTpl), z, x, y);
  } catch {
    return NextResponse.json({ error: "invalid pc template" }, { status: 400 });
  }

  if (!pcUrl.startsWith("https://planetarycomputer.microsoft.com/")) {
    return NextResponse.json({ error: "pc host not allowed" }, { status: 400 });
  }

  const [esriBuf, pcBuf] = await Promise.all([
    fetchBytes(esriTileUrl(z, x, y)),
    fetchBytes(pcUrl),
  ]);

  if (!esriBuf && !pcBuf) {
    return new NextResponse(null, { status: 204 });
  }
  if (!pcBuf && esriBuf) {
    const jpg = await sharp(esriBuf).jpeg({ quality: 82 }).toBuffer();
    return new NextResponse(new Uint8Array(jpg), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "public, max-age=3600",
      },
    });
  }
  if (!esriBuf && pcBuf) {
    // No Esri guide — still soft-blur thematic so blocks disappear.
    if (mode === "thematic") {
      const soft = await sharp(pcBuf)
        .resize(256, 256, { kernel: sharp.kernel.cubic })
        .blur(2.8)
        .jpeg({ quality: 85 })
        .toBuffer();
      return new NextResponse(new Uint8Array(soft), {
        headers: {
          "Content-Type": "image/jpeg",
          "Cache-Control": "public, max-age=3600",
          "X-Growa-SR": "thematic-blur-only",
        },
      });
    }
    const jpg = await sharp(pcBuf).jpeg({ quality: 82 }).toBuffer();
    return new NextResponse(new Uint8Array(jpg), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "public, max-age=3600",
      },
    });
  }

  try {
    const size = 256;
    // For thematic at city zoom, upsample from a softer decode path:
    // cubic resize + optional pre-blur in sharp before guided pass.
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
            // Stronger dissolve at high zoom where 10 m blocks are huge on screen.
            preBlurSigma: z >= 15 ? 9 : z >= 13 ? 7 : 5,
            guidedRadius: z >= 15 ? 10 : 8,
          })
        : fuseGuidedSfimHpa(esriRaw, pcRaw, size, size);

    const jpg = await sharp(fused, { raw: { width: size, height: size, channels: 3 } })
      .jpeg({ quality: 85 })
      .toBuffer();
    return new NextResponse(new Uint8Array(jpg), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "public, max-age=3600",
        "X-Growa-SR":
          mode === "thematic" ? "thematic-guided-smooth" : "guided-sfim-hpa",
      },
    });
  } catch (err) {
    console.error("sr-tile fuse failed", err);
    const jpg = await sharp(pcBuf!).jpeg({ quality: 82 }).toBuffer();
    return new NextResponse(new Uint8Array(jpg), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "public, max-age=600",
      },
    });
  }
}
