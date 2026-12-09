import { GOVCAT, MODE_GOV_KEYS } from "@/lib/cgis/catalog";

export type LegendItem = { color: string; label: string };

/** Sentinel-2 10 m land cover (Impact Observatory / Esri). */
export const LANDCOVER_CLASSES: LegendItem[] = [
  { color: "#1a5bab", label: "Water" },
  { color: "#358221", label: "Trees" },
  { color: "#87d19e", label: "Flooded vegetation" },
  { color: "#ffdb5c", label: "Crops" },
  { color: "#ed022a", label: "Built area" },
  { color: "#ede9e4", label: "Bare ground" },
  { color: "#f2faff", label: "Snow / ice" },
  { color: "#c8c8c8", label: "Clouds" },
  { color: "#c6ad8d", label: "Rangeland" },
];

export const GREEN_SCREEN_CLASSES: LegendItem[] = [
  { color: "#358221", label: "Trees" },
  { color: "#87d19e", label: "Flooded vegetation" },
  { color: "#ffdb5c", label: "Crops" },
  { color: "#c6ad8d", label: "Rangeland (candidate, not counted)" },
];

export const NDVI_RAMP: LegendItem[] = [
  { color: "#a6611a", label: "Low / bare" },
  { color: "#dfc27d", label: "Sparse" },
  { color: "#f5f5f5", label: "Moderate" },
  { color: "#80cdc1", label: "Healthy" },
  { color: "#018571", label: "Dense vegetation" },
];

export const NDMI_RAMP: LegendItem[] = [
  { color: "#bd995d", label: "Dry" },
  { color: "#d6d0a9", label: "Low moisture" },
  { color: "#9fcac2", label: "Moist" },
  { color: "#3a82a6", label: "High moisture" },
];

export const HEAT_RAMP: LegendItem[] = [
  { color: "#313695", label: "Cooler" },
  { color: "#74add1", label: "Mild" },
  { color: "#fee090", label: "Warm" },
  { color: "#f46d43", label: "Hot" },
  { color: "#a50026", label: "Hottest" },
];

export const HOTSPOT_RAMP: LegendItem[] = [
  { color: "#2166ac", label: "Cold spot" },
  { color: "#f7f7f7", label: "Not significant" },
  { color: "#b2182b", label: "Hot spot" },
];

export const UTFVI_RAMP: LegendItem[] = [
  { color: "#1a9850", label: "Excellent / none" },
  { color: "#91cf60", label: "Good" },
  { color: "#fee08b", label: "Normal" },
  { color: "#fc8d59", label: "Bad" },
  { color: "#d73027", label: "Worse / worst" },
];

function govLegend(keys: string[]): LegendItem[] {
  const items: LegendItem[] = [];
  for (const key of keys) {
    const cat = GOVCAT[key];
    if (!cat) continue;
    if (cat.classes?.length) {
      for (const [, label, color] of cat.classes) {
        if (!items.some((i) => i.label === label && i.color === color)) {
          items.push({ color, label });
        }
      }
    } else {
      items.push({
        color: cat.color,
        label: cat.outline ? `${cat.title} (outline)` : cat.title,
      });
    }
  }
  return items;
}

export function legendForMode(modeId: string | null | undefined): LegendItem[] {
  if (!modeId || modeId === "city") {
    return [
      { color: "#111111", label: "3D building edges" },
      { color: "#111111", label: "Road / park / water linework" },
    ];
  }

  if (modeId === "gov_park_veg") {
    return [
      { color: "#111111", label: "Park boundary" },
      { color: "#00E676", label: "Lawn" },
      { color: "#00C853", label: "Wooded area" },
      { color: "#64DD17", label: "Scrub" },
      { color: "#AEEA00", label: "Flower bed" },
      { color: "#76FF03", label: "Cultivated area" },
      { color: "#8a7a55", label: "Landscape areas inside parks" },
      { color: "#b7a55c", label: "Play / sports surfaces" },
      { color: "#80cdc1", label: "NDVI underlay (living green)" },
    ];
  }

  if (modeId === "gov_vegetation") {
    return [
      { color: "#00FF6A", label: "Plant canopy polygon (OSM)" },
      { color: "#B8FF2E", label: "Plant canopy polygon (imagery trace)" },
      { color: "#358221", label: "Living green gaps (satellite screening)" },
    ];
  }

  if (modeId === "nn_vegetation") {
    return [
      { color: "#00FF6A", label: "Tree canopy (NN scan)" },
      { color: "#7CFF3A", label: "Lawn / turf" },
      { color: "#C6FF00", label: "Crop field" },
      { color: "#A8E063", label: "Scrub" },
      { color: "#1DE9B6", label: "Mangrove-like" },
      { color: "#FFD54F", label: "Greenhouse" },
    ];
  }

  const govKeys = MODE_GOV_KEYS[modeId];
  if (govKeys?.length) return govLegend(govKeys);

  switch (modeId) {
    case "landcover":
      return LANDCOVER_CLASSES;
    case "green":
      return GREEN_SCREEN_CLASSES;
    case "ndvi":
      return NDVI_RAMP;
    case "ndmi":
      return NDMI_RAMP;
    case "heat":
      return HEAT_RAMP;
    case "hotspot":
      return HOTSPOT_RAMP;
    case "utfvi":
      return UTFVI_RAMP;
    case "inventory":
      return [
        { color: "#6C8952", label: "Park / garden" },
        { color: "#3E7946", label: "Vegetation" },
        { color: "#236B67", label: "Mangrove" },
        { color: "#B7A55C", label: "Sports / play" },
        { color: "#8d6e63", label: "Agriculture" },
      ];
    case "canopy":
      return [
        { color: "#f7fcf5", label: "Low canopy %" },
        { color: "#74c476", label: "Medium canopy %" },
        { color: "#00441b", label: "High canopy %" },
      ];
    case "cooling":
      return [
        { color: "#fff5f0", label: "Weak cooling Δ°C" },
        { color: "#fb6a4a", label: "Moderate cooling" },
        { color: "#67000d", label: "Strong cooling" },
      ];
    case "connectivity":
      return [
        { color: "#f7fbff", label: "Low dPC / connectivity" },
        { color: "#6baed6", label: "Medium" },
        { color: "#08306b", label: "High connectivity" },
      ];
    default:
      return [];
  }
}
