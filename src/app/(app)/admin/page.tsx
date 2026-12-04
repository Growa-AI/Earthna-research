import { AccountAccessPanel } from "@/components/admin/AccountAccessPanel";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { canAdmin, getEarthnaAccess, loadWorkspaceData } from "@/lib/auth/access";
import { CITYVIEW_ROLES } from "@/lib/earthna/roles";
import { format } from "date-fns";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const ctx = await getEarthnaAccess();
  const allowed = canAdmin(ctx.access.role, ctx.access.is_platform_admin);
  const data = await loadWorkspaceData();

  if (!allowed) {
    return (
      <div style={{ padding: 24, maxWidth: 720, margin: "0 auto" }}>
        <Card title="Admin">
          <p style={{ margin: 0, color: "var(--muted)" }}>
            Organization admin role required to grant CityView access to registered accounts.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div style={{ padding: 24, maxWidth: 1100, margin: "0 auto", display: "grid", gap: 16 }}>
      <div>
        <h1 style={{ margin: 0, fontSize: 28 }}>Admin</h1>
        <p style={{ margin: "8px 0 0", color: "var(--muted)", maxWidth: 640, lineHeight: 1.45 }}>
          Choose which registered growagov accounts can use Earthna CityView, assign their role, and
          review the contractual access window.
        </p>
      </div>

      <Card title="Registered accounts · CityView access">
        <AccountAccessPanel currentUserId={ctx.userId} />
      </Card>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1.1fr 0.9fr",
          gap: 16,
        }}
        className="cv-dash-grid"
      >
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

        <Card title="CityView roles">
          <ul style={{ margin: 0, paddingLeft: 18, color: "var(--muted)", lineHeight: 1.7 }}>
            {CITYVIEW_ROLES.map((r) => (
              <li key={r.id}>
                <strong style={{ color: "var(--growa-ink)" }}>{r.label}</strong> — {r.blurb}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
