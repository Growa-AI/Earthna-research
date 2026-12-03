import { BOXES } from "@/lib/esri/config";

export const PLANETARY = {
  dataApi: "https://planetarycomputer.microsoft.com/api/data/v1",
  attribution: "Microsoft Planetary Computer",
  copyrightVisual: "Microsoft Planetary Computer · ESA Sentinel-2",
  copyrightLulc: "Microsoft Planetary Computer · Impact Observatory",
  copyrightLandsat: "Microsoft Planetary Computer · USGS Landsat",
  /**
   * Presentation profile: cubic upsample + mild tone curve so 10 m Sentinel-2
   * reads closer to a seamless ~2.5 m commercial look at city zoom.
   */
  colorFormula: "sigmoidal RGB 4.5 0.42, saturation 1.18",
} as const;

type MosaicBody = {
  collections: string[];
  bbox: number[];
  datetime?: string;
  query?: Record<string, unknown>;
  sortby?: Array<{ field: string; direction: "asc" | "desc" }>;
};

type RenderParams = Record<string, string | number | boolean | string[]>;

export type PlanetaryScope = "doha" | "qatar";

const mosaicCache = new Map<string, string>();
const tileCache = new Map<string, string>();

function seasonDatetime(year: number, season: string): string {
  // Narrow windows → fewer scenes → more seamless / “harmonized” mosaics.
  if (season === "summer") {
    return `${year}-06-15T00:00:00Z/${year}-08-15T00:00:00Z`;
  }
  if (season === "winter") {
    return `${year}-01-10T00:00:00Z/${year}-02-28T00:00:00Z`;
  }
  return `${year}-01-01T00:00:00Z/${year + 1}-01-01T00:00:00Z`;
}

function bboxFor(scope: PlanetaryScope = "qatar"): number[] {
  return scope === "doha" ? [...BOXES.doha] : [...BOXES.qatar];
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

/**
 * Route PC mosaic tiles through Growa SR / harmonization proxy.
 * Prefer short `sid`+`q` URLs so ArcGIS WebTileLayer does not drop long requests.
 */
export function toSrProxyTileTemplate(
  pcXyzTemplate: string,
  origin = "",
  mode: "truecolor" | "thematic" = "truecolor",
) {
  const base = origin.replace(/\/$/, "");
  const m = pcXyzTemplate.match(
    /\/mosaic\/([^/?#]+)\/tiles\/WebMercatorQuad\/\{z\}\/\{x\}\/\{y\}(?:\?([^#]*))?/i,
  );
  if (m) {
    const sid = encodeURIComponent(m[1]!);
    const q = m[2] ? `&q=${encodeURIComponent(m[2])}` : "";
    return `${base}/api/planetary/sr-tile?z={level}&x={col}&y={row}&mode=${mode}&sid=${sid}${q}`;
  }
  const pc = encodeURIComponent(pcXyzTemplate);
  return `${base}/api/planetary/sr-tile?z={level}&x={col}&y={row}&mode=${mode}&pc=${pc}`;
}

/** Keep Esri 2D satellite readable under PC overlays. */
export const PC_OVERLAY = {
  underlayOpacity: 0.72,
  thematicOpacity: 0.48,
} as const;

export type PlanetaryLayerSpec = {
  title: string;
  copyright: string;
  tileTemplate: string;
  opacity?: number;
  /** Optional photographic underlay (harmonized Sentinel-2 visual). */
  underlay?: PlanetaryLayerSpec;
};

async function registerClearSentinel(
  year: number,
  season: string,
  scope: PlanetaryScope,
  cloudLt = 8,
): Promise<string> {
  return registerMosaic({
    collections: ["sentinel-2-l2a"],
    bbox: bboxFor(scope),
    datetime: seasonDatetime(year, season),
    query: { "eo:cloud_cover": { lt: cloudLt } },
    sortby: [{ field: "eo:cloud_cover", direction: "asc" }],
  });
}

/** Harmonized true-colour look — cubic resample + tone curve for a ~2.5 m feel. */
function harmonizedVisualParams(): RenderParams {
  return {
    collection: "sentinel-2-l2a",
    assets: "visual",
    asset_bidx: "visual|1,2,3",
    nodata: 0,
    resampling: "cubic",
    color_formula: PLANETARY.colorFormula,
  };
}

/**
 * TiTiler `normalizedIndex` = (band2 - band1) / (band2 + band1).
 * NDVI → B04, B08 · NDMI → B11, B08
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
    resampling: "cubic",
  };
}

async function buildHarmonizedVisual(
  year: number,
  season: string,
  scope: PlanetaryScope,
): Promise<PlanetaryLayerSpec> {
  const searchId = await registerClearSentinel(year, season, scope, 8);
  const tileTemplate = await mosaicTileTemplate(searchId, harmonizedVisualParams());
  return {
    title: `PC · SR truecolor (guided SFIM+HPA · ${season} ${year})`,
    copyright: PLANETARY.copyrightVisual,
    tileTemplate,
    opacity: PC_OVERLAY.underlayOpacity,
  };
}

/** True-colour Sentinel-2 mosaic — optional ground / PC underlay. */
export async function planetarySatelliteBasemap(
  year = 2024,
  season = "summer",
  scope: PlanetaryScope = "doha",
): Promise<PlanetaryLayerSpec> {
  return buildHarmonizedVisual(year, season, scope);
}

/**
 * Intelligence overlays from Planetary Computer.
 * Thematic products sit on a harmonized Sentinel-2 visual underlay so the
 * scene keeps a seamless ~2.5 m photographic look.
 */
export async function planetaryIntelligenceLayer(
  modeId: string,
  year = 2024,
  season = "summer",
  scope: PlanetaryScope = "doha",
): Promise<PlanetaryLayerSpec | null> {
  const bbox = bboxFor(scope);
  const datetime = seasonDatetime(year, season);
  const y = Math.min(year, 2023);
  const underlay = await buildHarmonizedVisual(year, season, scope);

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
        resampling: "cubic",
      });
      return {
        title:
          modeId === "green"
            ? `PC · Green screening (IO LULC ${y})`
            : `PC · Land cover (IO LULC ${y})`,
        copyright: PLANETARY.copyrightLulc,
        tileTemplate,
        opacity: PC_OVERLAY.thematicOpacity,
        underlay,
      };
    }
    case "ndvi": {
      const searchId = await registerClearSentinel(year, season, scope, 10);
      const tileTemplate = await mosaicTileTemplate(
        searchId,
        normalizedIndexParams(["B04", "B08"], "rdylgn", "-0.2,0.8"),
      );
      return {
        title: `PC · NDVI (${season} ${year})`,
        copyright: PLANETARY.copyrightVisual,
        tileTemplate,
        opacity: PC_OVERLAY.thematicOpacity,
        underlay,
      };
    }
    case "ndmi": {
      const searchId = await registerClearSentinel(year, season, scope, 10);
      const tileTemplate = await mosaicTileTemplate(
        searchId,
        normalizedIndexParams(["B11", "B08"], "rdylbu", "-0.5,0.5"),
      );
      return {
        title: `PC · NDMI (${season} ${year})`,
        copyright: PLANETARY.copyrightVisual,
        tileTemplate,
        opacity: PC_OVERLAY.thematicOpacity,
        underlay,
      };
    }
    case "heat":
    case "hotspot":
    case "utfvi": {
      const searchId = await registerMosaic({
        collections: ["landsat-c2-l2"],
        bbox,
        datetime,
        query: { "eo:cloud_cover": { lt: 25 } },
        sortby: [{ field: "eo:cloud_cover", direction: "asc" }],
      });
      const tileTemplate = await mosaicTileTemplate(searchId, {
        collection: "landsat-c2-l2",
        assets: "lwir11",
        rescale: "290,330",
        colormap_name: "thermal",
        asset_as_band: true,
        resampling: "cubic",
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
        opacity: PC_OVERLAY.thematicOpacity,
        underlay,
      };
    }
    default:
      return null;
  }
}
