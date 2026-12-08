/**
 * Vegetation inside parks — CGIS park boundaries + vegetation patches that
 * intersect those parks. Park polygons alone are not the full vegetated area
 * (see V18 / CGIS notes); this mode makes in-park plant cover visible.
 */

import { GOVBASE } from "./sources";
import { hexToRgba } from "./catalog";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ArcAny = any;

export const PARK_VEG_MODE = "gov_park_veg" as const;

export const PARK_VEG_COLORS = {
  parkOutline: "#111111",
  parkFill: "#d7e4cf",
  vegetation: "#00C853",
  landscape: "#8a7a55",
  playing: "#b7a55c",
} as const;

/** Strong per-entity colors for vegetation GFCODE classes inside parks. */
const VEG_ENTITY_COLORS: Record<string, string> = {
  TGARLAWN: "#00E676",
  TGARWDAR: "#00C853",
  TGARSCRB: "#64DD17",
  TGARFLBD: "#AEEA00",
  TGARCLAR: "#76FF03",
  TGARPLTN: "#1DE9B6",
  TGARRSVR: "#00BFA5",
  TGARRCKY: "#C6FF00",
};

const PARKS_URL = `${GOVBASE}Qatar_StreetMap_Hybrid_E/MapServer/21`;
const VEG_URL = `${GOVBASE}Qatar_StreetMap_Hybrid_E/MapServer/19`;
const LANDSCAPE_URL = `${GOVBASE}Qatar_StreetMap_Hybrid_E/MapServer/23`;

const SOURCE_LAYERS: Array<{
  key: string;
  url: string;
  where: string;
  color: string;
  title: string;
}> = [
  {
    key: "vegetation",
    url: VEG_URL,
    where: "(GFCODE <> 'TGARCLAR' OR GFCODE IS NULL)",
    color: PARK_VEG_COLORS.vegetation,
    title: "Vegetation inside parks",
  },
  {
    key: "landscape",
    url: LANDSCAPE_URL,
    where: "1=1",
    color: PARK_VEG_COLORS.landscape,
    title: "Landscape areas inside parks",
  },
  {
    key: "playing",
    url: PARKS_URL,
    where: "GFCODE IN ('TGARPLGD','TGARPLFD')",
    color: PARK_VEG_COLORS.playing,
    title: "Play / sports surfaces in park layer",
  },
];

function fillSymbol(color: string, outlineWidth = 0.6, fillAlpha = 0.78) {
  return {
    type: "simple-fill",
    color: hexToRgba(color, fillAlpha),
    outline: {
      color: [17, 30, 19, 0.95],
      width: outlineWidth,
    },
  };
}

export function parkBoundaryRenderer() {
  return {
    type: "simple",
    symbol: {
      type: "simple-fill",
      color: hexToRgba(PARK_VEG_COLORS.parkFill, 0.18),
      outline: {
        color: [17, 17, 17, 1],
        width: 2.1,
      },
    },
  };
}

async function queryIntersecting(
  arc: Record<string, ArcAny>,
  url: string,
  where: string,
  parkUnion: ArcAny,
  outSr: ArcAny,
): Promise<ArcAny[]> {
  const layer = new arc.FeatureLayer({ url });
  await layer.load();
  const q = layer.createQuery();
  q.where = where;
  q.geometry = parkUnion;
  q.spatialRelationship = "intersects";
  q.returnGeometry = true;
  q.outFields = ["OBJECTID", "GFCODE", "SHAPE_Area"];
  q.outSpatialReference = outSr;
  q.num = 4000;
  const res = await layer.queryFeatures(q);
  return res.features ?? [];
}

/**
 * Build a GraphicsLayer of CGIS plant-cover polygons that intersect mapped parks
 * in the current view (or national parks when extent is huge).
 */
export async function buildParkVegetationGraphics(opts: {
  arc: Record<string, ArcAny>;
  view: ArcAny;
  parksLayer: ArcAny;
  geometryEngine: ArcAny;
  opacity: number;
}): Promise<{ layer: ArcAny; stats: { parks: number; patches: number; sources: Record<string, number> } }> {
  const { arc, view, parksLayer, geometryEngine, opacity } = opts;

  const parkQuery = parksLayer.createQuery();
  parkQuery.where = "GFCODE = 'TGARPARK'";
  parkQuery.returnGeometry = true;
  parkQuery.outSpatialReference = view.spatialReference;
  parkQuery.outFields = ["OBJECTID", "SHAPE_Area"];
  // Prefer parks visible now — keeps the intersect query tractable.
  if (view.extent) {
    parkQuery.geometry = view.extent;
    parkQuery.spatialRelationship = "intersects";
  }
  parkQuery.num = 800;

  const parkRes = await parksLayer.queryFeatures(parkQuery);
  const parkFeatures = parkRes.features ?? [];
  if (!parkFeatures.length) {
    const empty = new arc.GraphicsLayer({
      title: "Vegetation inside parks",
      listMode: "hide",
      elevationInfo: { mode: "on-the-ground" },
      opacity,
    });
    return {
      layer: empty,
      stats: { parks: 0, patches: 0, sources: {} },
    };
  }

  const geoms = parkFeatures.map((f: ArcAny) => f.geometry).filter(Boolean);
  let parkUnion = geoms[0];
  try {
    if (geoms.length > 1 && geometryEngine?.union) {
      parkUnion = geometryEngine.union(geoms) ?? geoms[0];
    }
  } catch {
    parkUnion = geoms[0];
  }

  const sourceCounts: Record<string, number> = {};
  const seen = new Set<string>();
  const graphics: ArcAny[] = [];

  for (const src of SOURCE_LAYERS) {
    try {
      const feats = await queryIntersecting(
        arc,
        src.url,
        src.where,
        parkUnion,
        view.spatialReference,
      );
      let n = 0;
      for (const f of feats) {
        const oid = f.attributes?.OBJECTID ?? f.attributes?.objectid;
        const id = `${src.key}:${oid}`;
        if (seen.has(id)) continue;
        seen.add(id);
        n += 1;
        const gf = String(f.attributes?.GFCODE ?? "");
        const color =
          src.key === "vegetation"
            ? VEG_ENTITY_COLORS[gf] ?? PARK_VEG_COLORS.vegetation
            : src.color;
        graphics.push(
          new arc.Graphic({
            geometry: f.geometry,
            attributes: { ...f.attributes, source: src.key },
            symbol: fillSymbol(
              color,
              src.key === "vegetation" ? 1.4 : 0.7,
              src.key === "vegetation" ? 0.92 : 0.82,
            ),
          }),
        );
      }
      sourceCounts[src.key] = n;
    } catch (err) {
      console.warn("park vegetation query failed", src.key, err);
      sourceCounts[src.key] = 0;
    }
  }

  // Park outlines drawn last so boundaries stay readable over plant patches.
  for (const park of parkFeatures) {
    graphics.push(
      new arc.Graphic({
        geometry: park.geometry,
        attributes: { ...park.attributes, source: "park" },
        symbol: {
          type: "simple-fill",
          color: [0, 0, 0, 0],
          outline: { color: [17, 17, 17, 1], width: 2.2 },
        },
      }),
    );
  }

  const layer = new arc.GraphicsLayer({
    title: "Vegetation inside parks",
    listMode: "hide",
    elevationInfo: { mode: "on-the-ground" },
    opacity,
    graphics,
  });

  return {
    layer,
    stats: {
      parks: parkFeatures.length,
      patches: graphics.length - parkFeatures.length,
      sources: sourceCounts,
    },
  };
}
