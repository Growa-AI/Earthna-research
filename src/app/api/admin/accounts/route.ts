import { NextRequest, NextResponse } from "next/server";
import { canAdmin, getEarthnaAccess, isDemoMode } from "@/lib/auth/access";
import { isCityViewGrantRole } from "@/lib/earthna/roles";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

async function requireAdmin() {
  const ctx = await getEarthnaAccess();
  if (!ctx.userId && !ctx.demo) {
    return { ok: false as const, status: 401, error: "unauthenticated", ctx };
  }
  if (!canAdmin(ctx.access.role, ctx.access.is_platform_admin)) {
    return { ok: false as const, status: 403, error: "forbidden", ctx };
  }
  return { ok: true as const, ctx };
}

export async function GET() {
  const gate = await requireAdmin();
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status });
  }

  if (isDemoMode()) {
    return NextResponse.json({
      accounts: [
        {
          user_id: "demo-user",
          email: "demo@earthna.local",
          full_name: "Demo analyst",
          account_status: "active",
          created_at: new Date().toISOString(),
          membership_id: "demo-member",
          role: "cityview_analyst",
          membership_status: "active",
          joined_at: new Date().toISOString(),
        },
        {
          user_id: "demo-pending",
          email: "pending@example.com",
          full_name: "Pending registrant",
          account_status: "active",
          created_at: new Date().toISOString(),
          membership_id: null,
          role: null,
          membership_status: null,
          joined_at: null,
        },
      ],
      demo: true,
    });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("earthna_list_registered_accounts");
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ accounts: data ?? [], demo: false });
}

export async function POST(req: NextRequest) {
  const gate = await requireAdmin();
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status });
  }

  let body: {
    userId?: string;
    role?: string;
    status?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const userId = body.userId?.trim();
  const role = body.role?.trim() || "cityview_viewer";
  const status = body.status?.trim() || "active";

  if (!userId) {
    return NextResponse.json({ error: "userId required" }, { status: 400 });
  }
  if (!isCityViewGrantRole(role)) {
    return NextResponse.json({ error: "invalid role" }, { status: 400 });
  }
  if (!["active", "invited", "inactive"].includes(status)) {
    return NextResponse.json({ error: "invalid status" }, { status: 400 });
  }

  if (isDemoMode()) {
    return NextResponse.json({
      ok: true,
      demo: true,
      membership: {
        user_id: userId,
        role,
        status,
      },
    });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("earthna_set_member_access", {
    target_user_id: userId,
    new_role: role,
    new_status: status,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, membership: data, demo: false });
}
