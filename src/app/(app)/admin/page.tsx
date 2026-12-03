import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { canAdmin, getEarthnaAccess, loadWorkspaceData } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { format } from "date-fns";

export default async function AdminPage() {
  const ctx = await getEarthnaAccess();
  const allowed = canAdmin(ctx.access.role, ctx.access.is_platform_admin);
  const data = await loadWorkspaceData();

  let members: Array<{ id: string; role: string; status: string | null; user_id: string }> = [];
  if (allowed && !ctx.demo && ctx.access.organization_id) {
    const supabase = await createClient();
    const { data: rows } = await supabase
      .from("user_organization_members")
      .select("id, role, status, user_id")
      .eq("organization_id", ctx.access.organization_id)
      .order("created_at", { ascending: false });
    members = rows ?? [];
  }

  if (!allowed) {
    return (
      <div style={{ padding: 24, maxWidth: 720, margin: "0 auto" }}>
        <Card title="Admin">
          <p style={{ margin: 0, color: "var(--muted)" }}>
            Organization admin role required to manage invites and access windows.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div style={{ padding: 24, maxWidth: 1100, margin: "0 auto", display: "grid", gap: 16 }}>
      <div>
        <h1 style={{ margin: 0, fontSize: 28 }}>Admin</h1>
        <p style={{ margin: "8px 0 0", color: "var(--muted)" }}>
          Earthna tenant controls on growagov — members, roles and contractual access window.
        </p>
      </div>

      <Card title="Access window">
        {data.accessWindow ? (
          <div style={{ display: "grid", gap: 8 }}>
            <Badge tone="ok">{data.accessWindow.status}</Badge>
            <div>
              {format(new Date(data.accessWindow.starts_at), "dd MMM yyyy HH:mm")} →{" "}
              {format(new Date(data.accessWindow.ends_at), "dd MMM yyyy HH:mm")}
            </div>
            <p style={{ margin: 0, color: "var(--muted)" }}>{data.accessWindow.notes}</p>
          </div>
        ) : (
          <p style={{ margin: 0, color: "var(--muted)" }}>No window configured.</p>
        )}
      </Card>

      <Card title="Members">
        {ctx.demo ? (
          <p style={{ margin: 0, color: "var(--muted)" }}>
            Demo mode — membership list is available when connected to growagov with org admin role.
          </p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
            <thead>
              <tr style={{ textAlign: "left", color: "var(--muted)" }}>
                <th style={{ padding: "8px 0" }}>User ID</th>
                <th>Role</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {members.length === 0 && (
                <tr>
                  <td colSpan={3} style={{ padding: "12px 0", color: "var(--muted)" }}>
                    No members yet. Invite users via organization_invitations in Growa Gov / Supabase.
                  </td>
                </tr>
              )}
              {members.map((m) => (
                <tr key={m.id} style={{ borderTop: "1px solid var(--border)" }}>
                  <td style={{ padding: "10px 0", fontFamily: "monospace", fontSize: 12 }}>
                    {m.user_id}
                  </td>
                  <td>{m.role}</td>
                  <td>{m.status ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card title="Role catalogue (cityview domain)">
        <ul style={{ margin: 0, paddingLeft: 18, color: "var(--muted)", lineHeight: 1.7 }}>
          <li>cityview_viewer — read layers and dashboards</li>
          <li>cityview_analyst — exports and QA imports</li>
          <li>cityview_editor — publish product releases</li>
          <li>cityview_org_admin — invites and access windows</li>
        </ul>
      </Card>
    </div>
  );
}
