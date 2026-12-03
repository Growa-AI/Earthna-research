export const ESRI = {
  sdkVersion: "4.34",
  cssUrl: "https://js.arcgis.com/4.34/esri/themes/light/main.css",
  sdkUrl: "https://js.arcgis.com/4.34/",
  defaultWebSceneId:
    process.env.ARCGIS_WEBSCENE_ID || "789e93843c704ba3a1fa7a84d59bc5c7",
  /** Esri World Topographic vector style — used for black road / park / water edges. */
  topoItemId: "7dc6cea0b1764a1f9af2e679f642f0f5",
  /** Clear satellite ground under the 3D city (not hybrid — hybrid labels wash imagery). */
  satelliteBasemap: "satellite" as const,
} as const;

export const SERVICES = {
  landCover:
    "https://ic.imagery1.arcgis.com/arcgis/rest/services/Sentinel2_10m_LandCover/ImageServer",
  sentinel2: "https://sentinel.arcgis.com/arcgis/rest/services/Sentinel2/ImageServer",
  landsat: "https://landsat.arcgis.com/arcgis/rest/services/Landsat/MS/ImageServer",
} as const;

/** Camera tuples: [lon, lat, z, heading, tilt] — tilt>0 = oblique 3D. */
export const CAMERAS = {
  westbay: { lon: 51.5325, lat: 25.31, z: 1800, heading: 15, tilt: 55 },
  metro: { lon: 51.51, lat: 25.31, z: 46000, heading: 0, tilt: 0 },
  qatar: { lon: 51.42, lat: 25.48, z: 340000, heading: 0, tilt: 0 },
  corniche: { lon: 51.529, lat: 25.282, z: 3500, heading: 0, tilt: 48 },
  aspire: { lon: 51.445, lat: 25.245, z: 4300, heading: 0, tilt: 45 },
  lusail: { lon: 51.52, lat: 25.368, z: 5500, heading: 0, tilt: 45 },
} as const;

export const BOXES = {
  doha: [51.35, 25.12, 51.68, 25.5] as const,
  qatar: [50.64, 24.35, 52.55, 26.65] as const,
};

export type CameraKey = keyof typeof CAMERAS;
