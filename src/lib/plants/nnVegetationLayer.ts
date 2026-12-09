/**
 * Build an ArcGIS GraphicsLayer from NN vegetation GeoJSON features.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ArcAny = any;

const CLASS_COLORS: Record<string, number[]> = {
  tree_canopy: [0, 255, 106, 0.82],
  lawn_turf: [124, 255, 58, 0.72],
  crop_field: [198, 255, 0, 0.75],
  scrub: [168, 224, 99, 0.7],
  mangrove: [29, 233, 182, 0.78],
  greenhouse: [255, 213, 79, 0.7],
};

function symbolFor(cls: string) {
  return {
    type: "simple-fill",
    color: CLASS_COLORS[cls] ?? [0, 255, 106, 0.8],
    outline: { color: [8, 36, 14, 1], width: 1.2 },
  };
}

export type NnFeature = {
  type: string;
  id?: number | string;
  properties?: {
    class?: string;
    class_id?: number;
    score?: number;
    area_m2?: number;
  };
  geometry?: {
    type: string;
    coordinates: unknown;
  };
};

export function buildNnVegetationLayer(opts: {
  arc: Record<string, ArcAny>;
  features: NnFeature[];
}): ArcAny {
  const { arc, features } = opts;
  const wgs84 = { wkid: 4326 };
  const graphics = features
    .map((f) => {
      const geom = f.geometry;
      if (!geom?.coordinates) return null;
      const cls = f.properties?.class || "tree_canopy";
      const geometry = arc.Polygon
        ? new arc.Polygon({
            rings:
              geom.type === "MultiPolygon"
                ? (geom.coordinates as number[][][][]).flatMap((poly) => poly)
                : (geom.coordinates as number[][][]),
            spatialReference: wgs84,
          })
        : {
            type: "polygon",
            rings:
              geom.type === "MultiPolygon"
                ? (geom.coordinates as number[][][][]).flatMap((poly) => poly)
                : (geom.coordinates as number[][][]),
            spatialReference: wgs84,
          };
      return new arc.Graphic({
        geometry,
        attributes: {
          class: cls,
          class_id: f.properties?.class_id,
          score: f.properties?.score,
          area_m2: f.properties?.area_m2,
          id: f.id,
        },
        symbol: symbolFor(cls),
      });
    })
    .filter(Boolean);

  return new arc.GraphicsLayer({
    title: "NN vegetation (Qatar scan)",
    listMode: "hide",
    elevationInfo: { mode: "on-the-ground" },
    graphics,
  });
}

export async function fetchNnVegetationForExtent(extent: {
  west: number;
  south: number;
  east: number;
  north: number;
}): Promise<{ features: NnFeature[]; count: number; error?: string }> {
  const params = new URLSearchParams({
    west: String(extent.west),
    south: String(extent.south),
    east: String(extent.east),
    north: String(extent.north),
    limit: "4000",
  });
  try {
    const res = await fetch(`/api/vegetation/nn?${params}`, { cache: "no-store" });
    const j = await res.json();
    if (!res.ok) {
      return { features: [], count: 0, error: j.error || res.statusText };
    }
    const features = (j.features || []) as NnFeature[];
    return { features, count: features.length };
  } catch (err) {
    return {
      features: [],
      count: 0,
      error: err instanceof Error ? err.message : "fetch failed",
    };
  }
}
