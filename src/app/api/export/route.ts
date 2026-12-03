import { NextResponse } from "next/server";
import { z } from "zod";
import { canExport, requireEarthnaReader, isDemoMode } from "@/lib/auth/access";
const Body = z.object({
  job_type: z.enum(["geojson", "geopackage", "cog", "report_bundle", "metadata_json"]),
  filter: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(request: Request) {
  const gate = await requireEarthnaReader();
  if (!gate.ok) {
    return NextResponse.json({ error: gate.reason }, { status: gate.reason === "unauthenticated" ? 401 : 403 });
  }

  if (!canExport(gate.ctx.access.role) && !gate.ctx.access.is_platform_admin) {
    return NextResponse.json({ error: "analyst role required" }, { status: 403 });
  }

  const parsed = Body.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.message }, { status: 400 });
  }

  if (isDemoMode()) {
    return NextResponse.json({
      id: "demo-export-job",
      status: "queued",
      note: "Demo mode does not persist export jobs.",
    });
  }

  const orgId = gate.ctx.access.organization_id;
  if (!orgId || !gate.ctx.userId) {
    return NextResponse.json({ error: "missing org context" }, { status: 400 });
  }

  // Insert via RPC-less path: service role preferred for writes across schemas.
  // Using user client against public.earthna_export_jobs view is select-only; write to base table via admin if available.
  try {
    const { createAdminClient } = await import("@/lib/supabase/admin");
    const admin = createAdminClient();
    const { data, error } = await admin
      .schema("earthna")
      .from("export_jobs")
      .insert({
        organization_id: orgId,
        requested_by: gate.ctx.userId,
        job_type: parsed.data.job_type,
        status: "queued",
        filter: parsed.data.filter ?? {},
      })
      .select("id, status")
      .single();
    if (error) throw error;

    await admin.from("audit_logs").insert({
      user_id: gate.ctx.userId,
      organization_id: orgId,
      action: "cityview.export_requested",
      resource_type: "export_job",
      resource_id: data.id,
      changes: { job_type: parsed.data.job_type },
    });

    return NextResponse.json(data);
  } catch (e) {
    // Fallback when service role is not configured: acknowledge request without persistence.
    return NextResponse.json({
      id: null,
      status: "queued",
      warning:
        e instanceof Error
          ? `Persist skipped: ${e.message}. Set SUPABASE_SERVICE_ROLE_KEY to store export_jobs.`
          : "Persist skipped",
    });
  }
}
