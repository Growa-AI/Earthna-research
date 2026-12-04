import { GOVBASE } from "./sources";

export type CgisMetric = {
  key: string;
  title: string;
  count: number | null;
  areaM2: number | null;
  source: string;
  error?: string;
};

type StatSpec = {
  key: string;
  title: string;
  path: string;
  where?: string;
  areaField?: string;
};

/** Official green-inventory metrics for the dashboard. */
export const DASHBOARD_CGIS_SPECS: StatSpec[] = [
  {
    key: "parks",
    title: "Mapped parks",
    path: "Qatar_StreetMap_Hybrid_E/MapServer/21",
    where: "GFCODE = 'TGARPARK'",
  },
  {
    key: "playing",
    title: "Playgrounds & playing fields",
    path: "Qatar_StreetMap_Hybrid_E/MapServer/21",
    where: "GFCODE IN ('TGARPLGD','TGARPLFD')",
  },
  {
    key: "vegetation",
    title: "Mapped vegetation",
    path: "Qatar_StreetMap_Hybrid_E/MapServer/19",
  },
  {
    key: "mangrove",
    title: "Mapped mangroves",
    path: "Qatar_StreetMap_Hybrid_E/MapServer/20",
  },
  {
    key: "landscape",
    title: "Landscape areas",
    path: "Qatar_StreetMap_Hybrid_E/MapServer/23",
  },
  {
    key: "landparks",
    title: "Land-use parks",
    path: "General_Landuse_WGS84/MapServer/0",
    where: "LANDUSE = 15 AND SUB_LANDUSE IN (1501,1502)",
    areaField: "SHAPE.AREA",
  },
  {
    key: "recreation",
    title: "Open space & recreation (land use)",
    path: "General_Landuse_WGS84/MapServer/0",
    where: "LANDUSE = 15",
    areaField: "SHAPE.AREA",
  },
  {
    key: "agriculture",
    title: "Agricultural & green land",
    path: "General_Landuse_WGS84/MapServer/0",
    where: "LANDUSE = 19",
    areaField: "SHAPE.AREA",
  },
];

export type MunicipalityRow = {
  code: string;
  name: string;
  nameAr: string | null;
  areaM2: number;
};

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(20_000),
    next: { revalidate: 3600 },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function queryUrl(path: string, params: Record<string, string>) {
  const qs = new URLSearchParams(params);
  return `${GOVBASE}${path}/query?${qs.toString()}`;
}

async function featureCount(path: string, where = "1=1"): Promise<number> {
  const data = (await fetchJson(
    queryUrl(path, { where, returnCountOnly: "true", f: "json" }),
  )) as { count?: number; error?: { message?: string } };
  if (typeof data.count !== "number") {
    throw new Error(data.error?.message || "count missing");
  }
  return data.count;
}

async function featureAreaSum(
  path: string,
  where = "1=1",
  areaField = "SHAPE_Area",
): Promise<number | null> {
  try {
    const outStatistics = JSON.stringify([
      {
        statisticType: "sum",
        onStatisticField: areaField,
        outStatisticFieldName: "area",
      },
    ]);
    const data = (await fetchJson(
      queryUrl(path, { where, outStatistics, f: "json" }),
    )) as {
      features?: { attributes?: { area?: number | null } }[];
      error?: { message?: string };
    };
    if (data.error) return null;
    const area = data.features?.[0]?.attributes?.area;
    return typeof area === "number" && Number.isFinite(area) ? area : null;
  } catch {
    return null;
  }
}

export async function fetchCgisMetrics(): Promise<CgisMetric[]> {
  const results = await Promise.all(
    DASHBOARD_CGIS_SPECS.map(async (spec) => {
      const where = spec.where ?? "1=1";
      try {
        const [count, areaM2] = await Promise.all([
          featureCount(spec.path, where),
          featureAreaSum(spec.path, where, spec.areaField ?? "SHAPE_Area"),
        ]);
        return {
          key: spec.key,
          title: spec.title,
          count,
          areaM2,
          source: spec.path,
        } satisfies CgisMetric;
      } catch (err) {
        return {
          key: spec.key,
          title: spec.title,
          count: null,
          areaM2: null,
          source: spec.path,
          error: err instanceof Error ? err.message : "failed",
        } satisfies CgisMetric;
      }
    }),
  );
  return results;
}

export async function fetchMunicipalities(): Promise<MunicipalityRow[]> {
  try {
    const data = (await fetchJson(
      queryUrl("MunicipalityE/MapServer/0", {
        where: "1=1",
        outFields: "ENAME,ANAME,CODE,SHAPE.AREA",
        returnGeometry: "false",
        f: "json",
      }),
    )) as {
      features?: {
        attributes?: Record<string, string | number | null>;
      }[];
    };
    const rows = (data.features ?? [])
      .map((f) => {
        const a = f.attributes ?? {};
        const area = Number(a["SHAPE.AREA"] ?? a["Shape.STArea()"] ?? 0);
        return {
          code: String(a.CODE ?? a.ENAME ?? ""),
          name: String(a.ENAME ?? "Unknown"),
          nameAr: a.ANAME ? String(a.ANAME) : null,
          areaM2: Number.isFinite(area) ? area : 0,
        };
      })
      .filter((r) => r.name)
      .sort((a, b) => b.areaM2 - a.areaM2);
    return rows;
  } catch {
    return [];
  }
}
