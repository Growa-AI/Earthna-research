import { createClient } from "@/lib/supabase/server";
import {
  DEMO_ACCESS,
  DEMO_LAYERS,
  DEMO_RELEASES,
  DEMO_STUDY_AREAS,
  DEMO_WINDOW,
} from "@/lib/earthna/fixtures";
import type {
  AccessWindowRow,
  EarthnaAccess,
  LayerCatalogueRow,
  ProductReleaseRow,
  StudyAreaRow,
} from "@/lib/earthna/types";

export function isDemoMode() {
  return process.env.DEMO_MODE === "true";
}

export async function getEarthnaAccess(): Promise<{
  userId: string | null;
  email: string | null;
  access: EarthnaAccess;
  demo: boolean;
}> {
  if (isDemoMode()) {
    return {
      userId: "demo-user",
      email: "demo@earthna.local",
      access: DEMO_ACCESS,
      demo: true,
    };
  }

  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;

  if (!user) {
    return {
      userId: null,
      email: null,
      access: {
        is_member: false,
        can_read: false,
        role: null,
        is_platform_admin: false,
        organization_id: null,
        access_active: false,
      },
      demo: false,
    };
  }

  const { data, error } = await supabase.rpc("earthna_my_access");
  if (error || !data) {
    return {
      userId: user.id,
      email: user.email ?? null,
      access: {
        is_member: false,
        can_read: false,
        role: null,
        is_platform_admin: false,
        organization_id: null,
        access_active: false,
      },
      demo: false,
    };
  }

  return {
    userId: user.id,
    email: user.email ?? null,
    access: data as EarthnaAccess,
    demo: false,
  };
}

export async function requireEarthnaReader() {
  const ctx = await getEarthnaAccess();
  if (!ctx.userId && !ctx.demo) {
    return { ok: false as const, reason: "unauthenticated" as const, ctx };
  }
  if (!ctx.access.can_read) {
    return { ok: false as const, reason: "forbidden" as const, ctx };
  }
  return { ok: true as const, ctx };
}

export async function loadWorkspaceData() {
  if (isDemoMode()) {
    return {
      layers: DEMO_LAYERS,
      studyAreas: DEMO_STUDY_AREAS,
      releases: DEMO_RELEASES,
      accessWindow: DEMO_WINDOW,
    };
  }

  const supabase = await createClient();
  const [layers, areas, releases, windows] = await Promise.all([
    supabase
      .from("earthna_layer_catalogue")
      .select("*")
      .order("sort_order", { ascending: true }),
    supabase.from("earthna_study_areas").select("*").order("code"),
    supabase
      .from("earthna_product_releases")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase
      .from("earthna_access_windows")
      .select("*")
      .eq("status", "active")
      .order("ends_at", { ascending: false })
      .limit(1),
  ]);

  return {
    layers: (layers.data ?? []) as LayerCatalogueRow[],
    studyAreas: (areas.data ?? []) as StudyAreaRow[],
    releases: (releases.data ?? []) as ProductReleaseRow[],
    accessWindow: (windows.data?.[0] as AccessWindowRow | undefined) ?? null,
  };
}

export function canExport(role: string | null | undefined) {
  return (
    !!role &&
    ["cityview_analyst", "cityview_editor", "cityview_org_admin"].includes(role)
  );
}

export function canAdmin(role: string | null | undefined, isPlatformAdmin: boolean) {
  return isPlatformAdmin || role === "cityview_org_admin";
}
