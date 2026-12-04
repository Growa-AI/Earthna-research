import { isDemoMode } from "@/lib/auth/access";
import { fetchCgisMetrics, fetchMunicipalities } from "@/lib/cgis/liveStats";
import { createClient } from "@/lib/supabase/server";

export type TypologyBreakdown = {
  typology: string;
  count: number;
  areaM2: number;
};

export type InventorySnapshot = {
  polygonCount: number;
  totalAreaM2: number;
  byTypology: TypologyBreakdown[];
  source: "earthna" | "empty" | "demo";
};

export type DistrictStatRow = {
  district_code: string;
  district_name: string;
  year: number | null;
  season: string | null;
  green_fraction: number | null;
  mean_ndvi: number | null;
  mean_lst_c: number | null;
  cooling_delta_c: number | null;
};

async function loadInventorySnapshot(): Promise<InventorySnapshot> {
  if (isDemoMode()) {
    return {
      polygonCount: 0,
      totalAreaM2: 0,
      byTypology: [],
      source: "demo",
    };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("earthna_green_spaces")
      .select("typology, area_m2");

    if (error || !data) {
      return { polygonCount: 0, totalAreaM2: 0, byTypology: [], source: "empty" };
    }

    const map = new Map<string, TypologyBreakdown>();
    let totalAreaM2 = 0;
    for (const row of data) {
      const typology = row.typology || "unclassified";
      const area = typeof row.area_m2 === "number" ? row.area_m2 : 0;
      totalAreaM2 += area;
      const cur = map.get(typology) ?? { typology, count: 0, areaM2: 0 };
      cur.count += 1;
      cur.areaM2 += area;
      map.set(typology, cur);
    }

    return {
      polygonCount: data.length,
      totalAreaM2,
      byTypology: [...map.values()].sort((a, b) => b.count - a.count),
      source: data.length ? "earthna" : "empty",
    };
  } catch {
    return { polygonCount: 0, totalAreaM2: 0, byTypology: [], source: "empty" };
  }
}

async function loadDistrictStats(): Promise<DistrictStatRow[]> {
  if (isDemoMode()) return [];
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("earthna_district_stats")
      .select(
        "district_code, district_name, year, season, green_fraction, mean_ndvi, mean_lst_c, cooling_delta_c",
      )
      .order("district_name")
      .limit(50);
    if (error || !data) return [];
    return data as DistrictStatRow[];
  } catch {
    return [];
  }
}

export async function loadDashboardData() {
  const [cgis, municipalities, inventory, districts] = await Promise.all([
    fetchCgisMetrics(),
    fetchMunicipalities(),
    loadInventorySnapshot(),
    loadDistrictStats(),
  ]);

  const parks = cgis.find((m) => m.key === "parks");
  const vegetation = cgis.find((m) => m.key === "vegetation");
  const mangrove = cgis.find((m) => m.key === "mangrove");
  const recreation = cgis.find((m) => m.key === "recreation");

  return {
    fetchedAt: new Date().toISOString(),
    cgis,
    municipalities,
    inventory,
    districts,
    highlights: {
      parksCount: parks?.count ?? null,
      parksAreaM2: parks?.areaM2 ?? null,
      vegetationCount: vegetation?.count ?? null,
      vegetationAreaM2: vegetation?.areaM2 ?? null,
      mangroveCount: mangrove?.count ?? null,
      mangroveAreaM2: mangrove?.areaM2 ?? null,
      recreationCount: recreation?.count ?? null,
      recreationAreaM2: recreation?.areaM2 ?? null,
      municipalityCount: municipalities.length || null,
    },
  };
}

export function formatCount(n: number | null | undefined) {
  if (n == null || !Number.isFinite(n)) return "—";
  return new Intl.NumberFormat("en-US").format(Math.round(n));
}

export function formatAreaKm2(m2: number | null | undefined, digits = 1) {
  if (m2 == null || !Number.isFinite(m2)) return "—";
  const km2 = m2 / 1_000_000;
  return `${new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(km2)} km²`;
}

export function formatHa(m2: number | null | undefined) {
  if (m2 == null || !Number.isFinite(m2)) return "—";
  const ha = m2 / 10_000;
  return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(ha)} ha`;
}
