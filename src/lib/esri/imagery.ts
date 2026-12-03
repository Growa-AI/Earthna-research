import { SERVICES } from "./config";

export type ImagerySpec = {
  url: string;
  title: string;
  rasterFunction?: { functionName: string } | Record<string, unknown>;
  mosaicRule?: Record<string, unknown>;
  opacity?: number;
};

function seasonWindow(year: number, season: string): [string, string] {
  if (season === "summer") return [`${year}-06-01`, `${year}-09-01`];
  if (season === "winter") return [`${year}-01-01`, `${year}-03-01`];
  return [`${year}-01-01`, `${year + 1}-01-01`];
}

/**
 * Distinct imagery config per CityView intelligence mode.
 * Without these rules every LIVE mode looked like the same RGB mosaic.
 */
export function imagerySpecForMode(
  modeId: string,
  year = 2024,
  season = "summer",
): ImagerySpec | null {
  const y = Math.min(year, 2025);
  const [start, end] = seasonWindow(year, season);
  const useS2 = year >= 2024;
  const s2Dates = {
    method: "attribute",
    where: `acquisitiondate >= DATE '${start}' AND acquisitiondate < DATE '${end}' AND cloudcover <= 25`,
    sortField: "cloudcover",
    sortValue: 0,
    ascending: true,
    operation: "first",
  };
  const lsDates = {
    method: "attribute",
    where: `AcquisitionDate >= DATE '${start}' AND AcquisitionDate < DATE '${end}' AND CloudCover <= 25`,
    sortField: "CloudCover",
    sortValue: 0,
    ascending: true,
    operation: "first",
  };

  switch (modeId) {
    case "landcover":
      return {
        url: SERVICES.landCover,
        title: `Land cover ${y}`,
        rasterFunction: { functionName: "None" },
        mosaicRule: {
          method: "attribute",
          where: `Year = ${y}`,
          sortField: "Year",
          sortValue: y,
          ascending: false,
          operation: "first",
        },
        opacity: 0.72,
      };
    case "green":
      // Same LC source — visual identity is the green-class legend; raster is categorical LC.
      return {
        url: SERVICES.landCover,
        title: `Green vegetation screening ${y}`,
        rasterFunction: { functionName: "None" },
        mosaicRule: {
          method: "attribute",
          where: `Year = ${y}`,
          sortField: "Year",
          sortValue: y,
          ascending: false,
          operation: "first",
        },
        opacity: 0.7,
      };
    case "ndvi":
      return {
        url: useS2 ? SERVICES.sentinel2 : SERVICES.landsat,
        title: `NDVI ${start} → ${end}`,
        rasterFunction: { functionName: "NDVI Raw" },
        mosaicRule: useS2 ? s2Dates : lsDates,
        opacity: 0.7,
      };
    case "ndmi":
      return {
        url: useS2 ? SERVICES.sentinel2 : SERVICES.landsat,
        title: `NDMI ${start} → ${end}`,
        rasterFunction: {
          functionName: useS2
            ? "NDMI Colorized"
            : "Normalized Difference Moisture Index Colorized",
        },
        mosaicRule: useS2 ? s2Dates : lsDates,
        opacity: 0.7,
      };
    case "heat":
      return {
        url: SERVICES.landsat,
        title: `LST °C ${start} → ${end}`,
        rasterFunction: {
          functionName: "Band 10 Surface Temperature in Celsius",
        },
        mosaicRule: lsDates,
        opacity: 0.68,
      };
    case "hotspot":
      return {
        url: SERVICES.landsat,
        title: `Thermal context (hotspot preview) ${start} → ${end}`,
        rasterFunction: {
          functionName: "Band 10 Surface Temperature in Celsius",
        },
        mosaicRule: lsDates,
        opacity: 0.65,
      };
    case "utfvi":
      return {
        url: SERVICES.landsat,
        title: `Thermal context (UTFVI preview) ${start} → ${end}`,
        rasterFunction: {
          functionName: "Band 10 Surface Temperature in Celsius",
        },
        mosaicRule: lsDates,
        opacity: 0.65,
      };
    default:
      return null;
  }
}
