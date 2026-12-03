export const GOVBASE =
  "https://services.gisqatar.org.qa/server/rest/services/Vector/";

/** @deprecated Prefer `GOVCAT` / `officialUrl(key)` from `@/lib/cgis/catalog`. */
export const CGIS_SOURCES = [
  {
    key: "parks",
    title: "Mapped parks",
    path: "Qatar_StreetMap_Hybrid_E/MapServer/21",
  },
  {
    key: "vegetation",
    title: "Vegetation / cultivated",
    path: "Qatar_StreetMap_Hybrid_E/MapServer/19",
  },
  {
    key: "mangrove",
    title: "Mangroves",
    path: "Qatar_StreetMap_Hybrid_E/MapServer/20",
  },
  {
    key: "landuse",
    title: "General land use",
    path: "General_Landuse_WGS84/MapServer/0",
  },
  {
    key: "zoning",
    title: "Zoning",
    path: "ZoningE/MapServer/0",
  },
  {
    key: "municipality",
    title: "Municipalities",
    path: "MunicipalityE/MapServer/0",
  },
] as const;

export function officialUrl(path: string) {
  return GOVBASE + path;
}
