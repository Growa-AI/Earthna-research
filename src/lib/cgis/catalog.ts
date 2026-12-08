import { GOVBASE } from "./sources";

export type GovClass = [value: string | number, label: string, color: string];

export type GovCatEntry = {
  title: string;
  path: string;
  where?: string;
  color: string;
  outline?: boolean;
  nativeRenderer?: boolean;
  minScale?: number;
  classField?: string;
  classes?: GovClass[];
};

export const GOVCAT: Record<string, GovCatEntry> = {
  parks: {
    title: "Mapped parks",
    path: "Qatar_StreetMap_Hybrid_E/MapServer/21",
    where: "GFCODE = 'TGARPARK'",
    color: "#6C8952",
  },
  playing: {
    title: "Playgrounds & playing fields",
    path: "Qatar_StreetMap_Hybrid_E/MapServer/21",
    where: "GFCODE IN ('TGARPLGD','TGARPLFD')",
    color: "#B7A55C",
  },
  vegetation: {
    title: "Mapped vegetation",
    path: "Qatar_StreetMap_Hybrid_E/MapServer/19",
    // Area blobs only — CityView draws these as outlines; plants come from OSM/imagery points.
    color: "#00C853",
    classField: "GFCODE",
    classes: [
      ["TGARLAWN", "Lawn", "#00E676"],
      ["TGARWDAR", "Wooded area", "#00C853"],
      ["TGARSCRB", "Scrub", "#64DD17"],
      ["TGARFLBD", "Flower bed", "#AEEA00"],
      ["TGARCLAR", "Cultivated area", "#76FF03"],
      ["TGARPLTN", "Plantation", "#1DE9B6"],
      ["TGARRSVR", "Vegetated reserve", "#00BFA5"],
      ["TGARRCKY", "Rockery", "#C6FF00"],
    ],
  },
  mangrove: {
    title: "Mapped mangroves",
    path: "Qatar_StreetMap_Hybrid_E/MapServer/20",
    color: "#236B67",
  },
  landscape: {
    title: "Mapped landscape areas",
    path: "Qatar_StreetMap_Hybrid_E/MapServer/23",
    color: "#AA9470",
  },
  landparks: {
    title: "Land-use parks",
    path: "General_Landuse_WGS84/MapServer/0",
    where: "LANDUSE = 15 AND SUB_LANDUSE IN (1501,1502)",
    color: "#6C8952",
  },
  protected: {
    title: "Protected areas (land use)",
    path: "General_Landuse_WGS84/MapServer/0",
    where: "LANDUSE = 15 AND SUB_LANDUSE = 1503",
    color: "#277E71",
  },
  recreation: {
    title: "Open space & recreation",
    path: "General_Landuse_WGS84/MapServer/0",
    where: "LANDUSE = 15",
    color: "#8FA16A",
  },
  agriculture: {
    title: "Agricultural & green land",
    path: "General_Landuse_WGS84/MapServer/0",
    where: "LANDUSE = 19",
    color: "#97A64C",
  },
  farms: {
    title: "Farms & plant nurseries",
    path: "General_Landuse_WGS84/MapServer/0",
    where: "LANDUSE = 19 AND SUB_LANDUSE IN (1901,1902)",
    color: "#79933F",
  },
  sports: {
    title: "Sports facilities (land use)",
    path: "General_Landuse_WGS84/MapServer/0",
    where: "LANDUSE = 16",
    color: "#B69A5D",
  },
  zoningGreen: {
    title: "Green, recreation & conservation zoning",
    path: "ZoningE/MapServer/0",
    where: "ZONING IN ('OSR','OSRS','GB','EC','S')",
    color: "#7A9B58",
    classField: "ZONING",
    classes: [
      ["OSR", "Open space / recreation", "#6C8952"],
      ["OSRS", "Open space / recreation", "#6C8952"],
      ["GB", "Greenbelt", "#97BB62"],
      ["EC", "Environmental / conservation", "#287A70"],
      ["S", "Sports zone", "#B69A5D"],
    ],
  },
  landuse: {
    title: "General land use",
    path: "General_Landuse_WGS84/MapServer/0",
    color: "#9A8567",
    nativeRenderer: true,
    minScale: 300000,
  },
  zoning: {
    title: "Urban planning zoning",
    path: "ZoningE/MapServer/0",
    color: "#9A8567",
    nativeRenderer: true,
    minScale: 500000,
  },
  cadastre: {
    title: "Approved cadastral boundaries",
    path: "CadastrePlots/MapServer/0",
    color: "#111E13",
    outline: true,
    minScale: 80000,
  },
  municipality: {
    title: "Municipalities",
    path: "MunicipalityE/MapServer/0",
    color: "#111E13",
    outline: true,
  },
  district: {
    title: "Districts",
    path: "Zone_CadastrePlots_Qars/MapServer/0",
    color: "#6C8952",
    outline: true,
    minScale: 700000,
  },
  zone: {
    title: "Administrative zones",
    path: "Zone_CadastrePlots_Qars/MapServer/2",
    color: "#526D45",
    outline: true,
  },
};

/** mode_id → CGIS catalogue keys (from V18). */
export const MODE_GOV_KEYS: Record<string, string[]> = {
  gov_green: ["parks", "vegetation", "mangrove"],
  /** Park boundaries + plant-cover patches that intersect parks (custom loader). */
  gov_park_veg: ["parks"],
  gov_parks: ["parks"],
  gov_vegetation: ["vegetation"],
  gov_mangrove: ["mangrove"],
  gov_playing: ["playing"],
  gov_landscape: ["landscape"],
  gov_designated: ["landparks", "protected"],
  gov_recreation: ["recreation"],
  gov_agriculture: ["agriculture"],
  gov_farms: ["farms"],
  gov_sports: ["sports"],
  gov_zoninggreen: ["zoningGreen"],
  gov_landuse: ["landuse"],
  gov_zoning: ["zoning"],
  gov_cadastre: ["cadastre"],
  gov_municipality: ["municipality"],
  gov_district: ["district"],
  gov_zone: ["zone"],
};

/**
 * Metadata for intelligence modes — tiles are resolved at runtime via
 * Microsoft Planetary Computer (`src/lib/planetary/computer.ts`), not these URLs.
 */
export const LIVE_IMAGERY: Record<
  string,
  { url: string; title: string; opacity?: number }
> = {
  landcover: {
    url: "https://planetarycomputer.microsoft.com/api/data/v1",
    title: "PC · IO LULC annual land cover",
    opacity: 0.92,
  },
  green: {
    url: "https://planetarycomputer.microsoft.com/api/data/v1",
    title: "PC · Green screening (IO LULC)",
    opacity: 0.92,
  },
  ndvi: {
    url: "https://planetarycomputer.microsoft.com/api/data/v1",
    title: "PC · Sentinel-2 NDVI",
    opacity: 0.92,
  },
  ndmi: {
    url: "https://planetarycomputer.microsoft.com/api/data/v1",
    title: "PC · Sentinel-2 NDMI",
    opacity: 0.92,
  },
  heat: {
    url: "https://planetarycomputer.microsoft.com/api/data/v1",
    title: "PC · Landsat LST",
    opacity: 0.92,
  },
  hotspot: {
    url: "https://planetarycomputer.microsoft.com/api/data/v1",
    title: "PC · Landsat thermal hotspot preview",
    opacity: 0.92,
  },
  utfvi: {
    url: "https://planetarycomputer.microsoft.com/api/data/v1",
    title: "PC · Landsat UTFVI thermal preview",
    opacity: 0.92,
  },
};

export function officialUrl(key: string) {
  const entry = GOVCAT[key];
  if (!entry) throw new Error(`Unknown CGIS key ${key}`);
  return GOVBASE + entry.path;
}

export function hexToRgba(hex: string, a = 0.52): number[] {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
}
