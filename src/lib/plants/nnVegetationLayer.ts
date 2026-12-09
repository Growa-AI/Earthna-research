/**
 * Build an ArcGIS GraphicsLayer from NN vegetation GeoJSON features.
 * Style aims to match the dense outline look of the source GeoJSON viewer.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ArcAny = any;

const CLASS_COLORS: Record<string, { fill: number[]; outline: number[] }> = {
  tree_canopy: { fill: [0, 220, 90, 0.38], outline: [0, 90, 35, 0.95] },
  lawn_turf: { fill: [110, 230, 70, 0.22], outline: [40, 120, 40, 0.7] },
  crop_field: { fill: [190, 240, 40, 0.28], outline: [80, 120, 20, 0.8] },
  scrub: { fill: [150, 210, 90, 0.28], outline: [60, 100, 40, 0.75] },
  mangrove: { fill: [20, 200, 160, 0.35], outline: [10, 90, 70, 0.9] },
  greenhouse: { fill: [255, 213, 79, 0.3], outline: [140, 110, 20, 0.8] },
};

function symbolFor(cls: string, areaM2?: number) {
  const c = CLASS_COLORS[cls] ?? CLASS_COLORS.tree_canopy;
  // Large patches: lighter fill so they don't blot out the city.
  const large = typeof areaM2 === "number" && areaM2 >= 2500;
  return {
    type: "simple-fill",
    color: large ? [c.fill[0], c.fill[1], c.fill[2], Math.min(0.18, c.fill[3])] : c.fill,
    outline: {
      color: c.outline,
      width: large ? 0.8 : 1.1,
    },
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

function ringsFromGeometry(geom: NonNullable<NnFeature["geometry"]>): number[][][] {
  if (geom.type === "MultiPolygon") {
    return (geom.coordinates as number[][][][]).flatMap((poly) => poly);
  }
  return geom.coordinates as number[][][];
}

/** Drop degenerate rings that collapse to triangles spanning huge areas. */
function isUsableRing(ring: number[][], areaM2?: number): boolean {
  if (!Array.isArray(ring) || ring.length < 4) return false;
  if (ring.length <= 4 && typeof areaM2 === "number" && areaM2 > 400) {
    // Triangle leftovers from over-simplification — hide them.
    return false;
  }
  return true;
}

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
      const areaM2 = f.properties?.area_m2;
      const rings = ringsFromGeometry(geom).filter((r) => isUsableRing(r, areaM2));
      if (!rings.length) return null;
      const geometry = arc.Polygon
        ? new arc.Polygon({ rings, spatialReference: wgs84 })
        : { type: "polygon", rings, spatialReference: wgs84 };
      return new arc.Graphic({
        geometry,
        attributes: {
          class: cls,
          class_id: f.properties?.class_id,
          score: f.properties?.score,
          area_m2: areaM2,
          id: f.id,
        },
        symbol: symbolFor(cls, areaM2),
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
    limit: "8000",
    min_area: "8",
    max_area: "80000",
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
