import { BOXES } from "@/lib/esri/config";

export const PLANETARY = {
  dataApi: "https://planetarycomputer.microsoft.com/api/data/v1",
  attribution: "Microsoft Planetary Computer",
  copyrightVisual: "Microsoft Planetary Computer · ESA Sentinel-2",
  copyrightLulc: "Microsoft Planetary Computer · Impact Observatory",
  copyrightLandsat: "Microsoft Planetary Computer · USGS Landsat",
} as const;

type MosaicBody = {
  collections: string[];
  bbox: number[];
  datetime?: string;
  query?: Record<string, unknown>;
};

type RenderParams = Record<string, string | number | boolean | string[]>;

const mosaicCache = new Map<string, string>();
const tileCache = new Map<string, string>();

function seasonDatetime(year: number, season: string): string {
  if (season === "summer") {
    return `${year}-06-01T00:00:00Z/${year}-09-01T00:00:00Z`;
  }
  if (season === "winter") {
    return `${year}-01-01T00:00:00Z/${year}-03-01T00:00:00Z`;
  }
  return `${year}-01-01T00:00:00Z/${year + 1}-01-01T00:00:00Z`;
}

function cacheKey(parts: unknown[]) {
  return JSON.stringify(parts);
}

async function registerMosaic(body: MosaicBody): Promise<string> {
  const key = cacheKey(["register", body]);
  const hit = mosaicCache.get(key);
  if (hit) return hit;

  const res = await fetch(`${PLANETARY.dataApi}/mosaic/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`Planetary Computer mosaic register failed (${res.status})`);
  }
  const json = (await res.json()) as { searchid?: string; id?: string };
  const id = json.searchid || json.id;
  if (!id) throw new Error("Planetary Computer did not return a mosaic search id");
  mosaicCache.set(key, id);
  return id;
}

async function mosaicTileTemplate(
  searchId: string,
  params: RenderParams,
): Promise<string> {
  const key = cacheKey(["tiles", searchId, params]);
  const hit = tileCache.get(key);
  if (hit) return hit;

  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (Array.isArray(v)) v.forEach((item) => qs.append(k, String(item)));
    else qs.set(k, String(v));
  }
  const res = await fetch(
    `${PLANETARY.dataApi}/mosaic/${searchId}/tilejson.json?${qs.toString()}`,
  );
  if (!res.ok) {
    throw new Error(`Planetary Computer tilejson failed (${res.status})`);
  }
  const json = (await res.json()) as { tiles?: string[] };
  const tpl = json.tiles?.[0];
  if (!tpl) throw new Error("Planetary Computer tilejson had no tiles");
  tileCache.set(key, tpl);
  return tpl;
}

/** ArcGIS WebTileLayer expects {level}/{col}/{row}, not {z}/{x}/{y}. */
export function toArcGisTileTemplate(xyzTemplate: string) {
  return xyzTemplate
    .replaceAll("{z}", "{level}")
    .replaceAll("{x}", "{col}")
    .replaceAll("{y}", "{row}");
}

export type PlanetaryLayerSpec = {
  title: string;
  copyright: string;
  tileTemplate: string;
  opacity?: number;
};

/**
 * TiTiler `normalizedIndex` = (band2 - band1) / (band2 + band1).
 * Pass assets in [denominator-side, numerator-side] order:
 * NDVI (NIR-Red)/(NIR+Red) → B04, B08
 * NDMI (NIR-SWIR)/(NIR+SWIR) → B11, B08
 */
function normalizedIndexParams(
  assets: [string, string],
  colormap: string,
  rescale: string,
): RenderParams {
  return {
    collection: "sentinel-2-l2a",
    assets,
    algorithm: "normalizedIndex",
    asset_as_band: true,
    colormap_name: colormap,
    rescale,
  };
}

/** True-colour Sentinel-2 mosaic for Qatar — optional ground under the 3D city. */
export async function planetarySatelliteBasemap(
  year = 2024,
  season = "summer",
): Promise<PlanetaryLayerSpec> {
  const searchId = await registerMosaic({
    collections: ["sentinel-2-l2a"],
    bbox: [...BOXES.qatar],
    datetime: seasonDatetime(year, season),
    query: { "eo:cloud_cover": { lt: 20 } },
  });
  const tileTemplate = await mosaicTileTemplate(searchId, {
    collection: "sentinel-2-l2a",
    assets: "visual",
    asset_bidx: "visual|1,2,3",
    nodata: 0,
  });
  return {
    title: `Planetary Computer · Sentinel-2 (${season} ${year})`,
    copyright: PLANETARY.copyrightVisual,
    tileTemplate,
  };
}

/**
 * Intelligence overlays from Planetary Computer collections.
 * Returns null for non-imagery modes.
 */
export async function planetaryIntelligenceLayer(
  modeId: string,
  year = 2024,
  season = "summer",
): Promise<PlanetaryLayerSpec | null> {
  const bbox = [...BOXES.qatar];
  const datetime = seasonDatetime(year, season);
  const y = Math.min(year, 2023); // io-lulc annual often lags one year

  switch (modeId) {
    case "landcover":
    case "green": {
      const searchId = await registerMosaic({
        collections: ["io-lulc-annual-v02"],
        bbox,
        datetime: `${y}-01-01T00:00:00Z/${y + 1}-01-01T00:00:00Z`,
      });
      const tileTemplate = await mosaicTileTemplate(searchId, {
        collection: "io-lulc-annual-v02",
        assets: "data",
        colormap_name: "io-lulc-9-class",
      });
      return {
        title:
          modeId === "green"
            ? `PC · Green screening (IO LULC ${y})`
            : `PC · Land cover (IO LULC ${y})`,
        copyright: PLANETARY.copyrightLulc,
        tileTemplate,
        opacity: 0.92,
      };
    }
    case "ndvi": {
      const searchId = await registerMosaic({
        collections: ["sentinel-2-l2a"],
        bbox,
        datetime,
        query: { "eo:cloud_cover": { lt: 25 } },
      });
      // (B08 - B04) / (B08 + B04)
      const tileTemplate = await mosaicTileTemplate(
        searchId,
        normalizedIndexParams(["B04", "B08"], "rdylgn", "-0.2,0.8"),
      );
      return {
        title: `PC · NDVI (${season} ${year})`,
        copyright: PLANETARY.copyrightVisual,
        tileTemplate,
        opacity: 0.92,
      };
    }
    case "ndmi": {
      const searchId = await registerMosaic({
        collections: ["sentinel-2-l2a"],
        bbox,
        datetime,
        query: { "eo:cloud_cover": { lt: 25 } },
      });
      // (B08 - B11) / (B08 + B11)
      const tileTemplate = await mosaicTileTemplate(
        searchId,
        normalizedIndexParams(["B11", "B08"], "rdylbu", "-0.5,0.5"),
      );
      return {
        title: `PC · NDMI (${season} ${year})`,
        copyright: PLANETARY.copyrightVisual,
        tileTemplate,
        opacity: 0.92,
      };
    }
    case "heat":
    case "hotspot":
    case "utfvi": {
      const searchId = await registerMosaic({
        collections: ["landsat-c2-l2"],
        bbox,
        datetime,
        query: { "eo:cloud_cover": { lt: 40 } },
      });
      const tileTemplate = await mosaicTileTemplate(searchId, {
        collection: "landsat-c2-l2",
        assets: "lwir11",
        rescale: "290,330",
        colormap_name: "thermal",
        asset_as_band: true,
      });
      const label =
        modeId === "heat"
          ? "LST"
          : modeId === "hotspot"
            ? "Thermal hotspot preview"
            : "UTFVI thermal preview";
      return {
        title: `PC · ${label} (${season} ${year})`,
        copyright: PLANETARY.copyrightLandsat,
        tileTemplate,
        opacity: 0.92,
      };
    }
    default:
      return null;
  }
}
