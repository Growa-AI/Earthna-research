import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { getEarthnaAccess, loadWorkspaceData } from "@/lib/auth/access";
import { format } from "date-fns";

export default async function DashboardPage() {
  const ctx = await getEarthnaAccess();
  const data = await loadWorkspaceData();

  const validated = data.layers.filter((l) => l.status === "validated").length;
  const preview = data.layers.filter((l) => l.status === "preview").length;

  return (
    <div style={{ padding: 24, maxWidth: 1200, margin: "0 auto", display: "grid", gap: 16 }}>
      <div>
        <h1 style={{ margin: 0, fontSize: 28 }}>Phase 1 dashboard</h1>
        <p style={{ margin: "8px 0 0", color: "var(--muted)" }}>
          National framing and Doha inventory KPIs — populated as product releases land in growagov.
        </p>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          gap: 12,
        }}
      >
        {[
          ["Catalogue layers", String(data.layers.length)],
          ["Validated modes", String(validated)],
          ["Preview modes", String(preview)],
          ["Study areas", String(data.studyAreas.length)],
          ["Releases", String(data.releases.length)],
          ["Role", ctx.access.role?.replace("cityview_", "") ?? "—"],
        ].map(([label, value]) => (
          <div
            key={label}
            style={{
              background: "#fff",
              border: "1px solid var(--border)",
              borderRadius: 12,
              padding: 16,
            }}
          >
            <div style={{ fontSize: 12, color: "var(--muted)" }}>{label}</div>
            <div style={{ fontSize: 28, fontWeight: 750, marginTop: 6 }}>{value}</div>
          </div>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 16 }}>
        <Card title="Access window">
          {data.accessWindow ? (
            <div style={{ display: "grid", gap: 8, fontSize: 14 }}>
              <div>
                <Badge tone="ok">{data.accessWindow.status}</Badge>
              </div>
              <div>
                {format(new Date(data.accessWindow.starts_at), "dd MMM yyyy")} →{" "}
                {format(new Date(data.accessWindow.ends_at), "dd MMM yyyy")}
              </div>
              <p style={{ margin: 0, color: "var(--muted)" }}>{data.accessWindow.notes}</p>
            </div>
          ) : (
            <p style={{ margin: 0, color: "var(--muted)" }}>No active access window.</p>
          )}
        </Card>
        <Card title="Product releases">
          <div style={{ display: "grid", gap: 10 }}>
            {data.releases.length === 0 && (
              <p style={{ margin: 0, color: "var(--muted)" }}>No releases yet.</p>
            )}
            {data.releases.map((r) => (
              <div
                key={r.id}
                style={{ border: "1px solid var(--border)", borderRadius: 8, padding: 10 }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <strong>{r.title}</strong>
                  <Badge tone={r.status === "validated" ? "ok" : "warn"}>{r.status}</Badge>
                </div>
                <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>
                  {r.code} · v{r.version}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card title="SOW coverage board">
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
          <thead>
            <tr style={{ textAlign: "left", color: "var(--muted)" }}>
              <th style={{ padding: "8px 0" }}>Deliverable</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {[
              ["National framing scan", "Preview layers live"],
              ["Doha 1 m inventory + typologies", "Awaiting EO publish"],
              ["Per-polygon science + UHI + connectivity", "Schema ready"],
              ["CityView tenant + 6 months access", "growagov org + access_windows"],
              ["Methodology + Phase 1 report", "Reports module ready"],
            ].map(([d, s]) => (
              <tr key={d} style={{ borderTop: "1px solid var(--border)" }}>
                <td style={{ padding: "10px 0" }}>{d}</td>
                <td>{s}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
