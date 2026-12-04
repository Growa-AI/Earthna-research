import type { CSSProperties } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { getEarthnaAccess, loadWorkspaceData } from "@/lib/auth/access";
import { format, formatDistanceToNowStrict, isAfter, isBefore } from "date-fns";

function statusTone(status: string): "ok" | "warn" | "neutral" | "info" {
  if (status === "validated" || status === "available" || status === "active") return "ok";
  if (status === "preview") return "warn";
  if (status === "unavailable") return "neutral";
  return "info";
}

function accessSummary(window: {
  starts_at: string;
  ends_at: string;
  status: string;
} | null) {
  if (!window) {
    return {
      tone: "warn" as const,
      label: "No access window",
      detail: "Ask a CityView admin to open a delivery window for your organisation.",
    };
  }
  const start = new Date(window.starts_at);
  const end = new Date(window.ends_at);
  const now = new Date();
  if (window.status !== "active" || isAfter(now, end)) {
    return {
      tone: "warn" as const,
      label: "Access expired or inactive",
      detail: `Last window ended ${format(end, "dd MMM yyyy")}.`,
    };
  }
  if (isBefore(now, start)) {
    return {
      tone: "info" as const,
      label: "Access starts soon",
      detail: `Opens ${format(start, "dd MMM yyyy")}.`,
    };
  }
  return {
    tone: "ok" as const,
    label: "Access active",
    detail: `Ends ${format(end, "dd MMM yyyy")} · ${formatDistanceToNowStrict(end, { addSuffix: true })}`,
  };
}

export default async function DashboardPage() {
  const ctx = await getEarthnaAccess();
  const data = await loadWorkspaceData();
  const access = accessSummary(data.accessWindow);
  const liveLayers = data.layers.filter((l) =>
    ["available", "validated", "preview"].includes(l.status),
  );
  const groups = [...new Set(liveLayers.map((l) => l.group_name))];
  const role = ctx.access.role?.replace(/^cityview_/, "") ?? "viewer";

  return (
    <div
      style={{
        padding: "24px 24px 40px",
        maxWidth: 1100,
        margin: "0 auto",
        display: "grid",
        gap: 18,
      }}
    >
      <header
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          gap: 16,
          alignItems: "flex-end",
        }}
      >
        <div>
          <div
            style={{
              fontSize: 10,
              fontWeight: 700,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color: "var(--muted)",
            }}
          >
            Earthna · CityView
          </div>
          <h1 style={{ margin: "6px 0 0", fontSize: 28, letterSpacing: "-0.02em" }}>
            Workspace overview
          </h1>
          <p style={{ margin: "8px 0 0", color: "var(--muted)", maxWidth: 560, lineHeight: 1.45 }}>
            Open the 3D map for Doha and Qatar, review which layers are live, and jump to inventory
            or data tools. This page tracks what you can use today — not internal delivery notes.
          </p>
        </div>
        <Link
          href="/cityview"
          className="g-btn g-btn--primary"
          style={{
            display: "inline-flex",
            alignItems: "center",
            height: 42,
            padding: "0 18px",
            borderRadius: 999,
            fontWeight: 650,
            fontSize: 14,
          }}
        >
          Open CityView map
        </Link>
      </header>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
          gap: 12,
        }}
      >
        <div style={statCard}>
          <div style={statLabel}>Your access</div>
          <div style={{ marginTop: 8 }}>
            <Badge tone={access.tone}>{access.label}</Badge>
          </div>
          <p style={statHint}>{access.detail}</p>
        </div>
        <div style={statCard}>
          <div style={statLabel}>Signed in as</div>
          <div style={statValue}>{ctx.email ?? "—"}</div>
          <p style={statHint}>Role · {role}</p>
        </div>
        <div style={statCard}>
          <div style={statLabel}>Map layers ready</div>
          <div style={statValue}>{liveLayers.length}</div>
          <p style={statHint}>
            {liveLayers.filter((l) => l.status === "preview").length} preview ·{" "}
            {liveLayers.filter((l) => l.status === "validated" || l.status === "available").length}{" "}
            available
          </p>
        </div>
        <div style={statCard}>
          <div style={statLabel}>Study areas</div>
          <div style={statValue}>{data.studyAreas.length}</div>
          <p style={statHint}>
            {data.studyAreas.filter((a) => a.is_official).length} official ·{" "}
            {data.studyAreas.filter((a) => !a.is_official).length} preliminary
          </p>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0, 1.4fr) minmax(260px, 0.9fr)",
          gap: 16,
        }}
        className="cv-dash-grid"
      >
        <Card title="Live in CityView">
          <p style={{ margin: "0 0 14px", fontSize: 13, color: "var(--muted)", lineHeight: 1.45 }}>
            Layers you can toggle in the map. Preview means exploratory EO; validated / available
            are ready for Earthna review.
          </p>
          <div style={{ display: "grid", gap: 14 }}>
            {groups.map((g) => (
              <div key={g}>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                    color: "var(--muted)",
                    marginBottom: 8,
                  }}
                >
                  {g}
                </div>
                <div style={{ display: "grid", gap: 6 }}>
                  {liveLayers
                    .filter((l) => l.group_name === g)
                    .map((l) => (
                      <Link
                        key={l.id}
                        href="/cityview"
                        style={{
                          display: "grid",
                          gridTemplateColumns: "10px 1fr auto",
                          gap: 10,
                          alignItems: "center",
                          padding: "10px 12px",
                          border: "1px solid var(--border-subtle)",
                          borderRadius: 10,
                          background: "#fff",
                        }}
                      >
                        <span
                          style={{
                            width: 10,
                            height: 10,
                            borderRadius: 2,
                            background: l.color,
                          }}
                        />
                        <span style={{ minWidth: 0 }}>
                          <strong style={{ fontSize: 13, display: "block" }}>{l.name}</strong>
                          <span style={{ fontSize: 12, color: "var(--muted)" }}>
                            {l.tag} · {l.description}
                          </span>
                        </span>
                        <Badge tone={statusTone(l.status)}>{l.status}</Badge>
                      </Link>
                    ))}
                </div>
              </div>
            ))}
            {liveLayers.length === 0 && (
              <p style={{ margin: 0, color: "var(--muted)" }}>
                No catalogue layers yet. Check Admin membership or demo fixtures.
              </p>
            )}
          </div>
        </Card>

        <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
          <Card title="Shortcuts">
            <div style={{ display: "grid", gap: 8 }}>
              {[
                {
                  href: "/cityview",
                  title: "CityView map",
                  blurb: "3D Doha / Qatar · CGIS + satellite layers",
                },
                {
                  href: "/inventory",
                  title: "National inventory",
                  blurb: "Search green-space polygons in growagov",
                },
                {
                  href: "/data",
                  title: "Data import & export",
                  blurb: "Validated GeoJSON and CGIS source links",
                },
                {
                  href: "/reports",
                  title: "Reports & methodology",
                  blurb: "Product releases and Phase 1 docs",
                },
              ].map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  style={{
                    display: "block",
                    padding: "12px 12px",
                    borderRadius: 10,
                    border: "1px solid var(--border-subtle)",
                    background: "var(--growa-stone-50)",
                  }}
                >
                  <strong style={{ fontSize: 13 }}>{item.title}</strong>
                  <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 3 }}>
                    {item.blurb}
                  </div>
                </Link>
              ))}
            </div>
          </Card>

          <Card title="Delivery window">
            {data.accessWindow ? (
              <div style={{ display: "grid", gap: 8, fontSize: 14 }}>
                <Badge tone={access.tone}>{data.accessWindow.status}</Badge>
                <div>
                  {format(new Date(data.accessWindow.starts_at), "dd MMM yyyy")} →{" "}
                  {format(new Date(data.accessWindow.ends_at), "dd MMM yyyy")}
                </div>
                {data.accessWindow.notes ? (
                  <p style={{ margin: 0, color: "var(--muted)", fontSize: 13 }}>
                    {data.accessWindow.notes}
                  </p>
                ) : null}
              </div>
            ) : (
              <p style={{ margin: 0, color: "var(--muted)", fontSize: 13 }}>
                No active window. Contact a CityView org admin.
              </p>
            )}
          </Card>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 16,
        }}
        className="cv-dash-grid"
      >
        <Card title="Study areas">
          <div style={{ display: "grid", gap: 8 }}>
            {data.studyAreas.map((a) => (
              <div
                key={a.id}
                style={{
                  padding: "12px 12px",
                  border: "1px solid var(--border-subtle)",
                  borderRadius: 10,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <strong style={{ fontSize: 13 }}>{a.name}</strong>
                  <Badge tone={a.is_official ? "ok" : "warn"}>
                    {a.is_official ? "official" : "preliminary"}
                  </Badge>
                </div>
                <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>
                  {a.kind}
                  {a.notes ? ` · ${a.notes}` : ""}
                </div>
              </div>
            ))}
            {data.studyAreas.length === 0 && (
              <p style={{ margin: 0, color: "var(--muted)" }}>No study areas configured.</p>
            )}
          </div>
        </Card>

        <Card title="Published releases">
          <div style={{ display: "grid", gap: 8 }}>
            {data.releases.length === 0 && (
              <p style={{ margin: 0, color: "var(--muted)", fontSize: 13 }}>
                No Earthna product releases yet. When EO workers publish, they appear here and in
                Reports.
              </p>
            )}
            {data.releases.map((r) => (
              <div
                key={r.id}
                style={{
                  padding: "12px 12px",
                  border: "1px solid var(--border-subtle)",
                  borderRadius: 10,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <strong style={{ fontSize: 13 }}>{r.title}</strong>
                  <Badge tone={statusTone(r.status)}>{r.status}</Badge>
                </div>
                <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>
                  {r.code} · v{r.version}
                  {r.published_at
                    ? ` · ${format(new Date(r.published_at), "dd MMM yyyy")}`
                    : " · not published"}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

const statCard: CSSProperties = {
  background: "#fff",
  border: "1px solid var(--border-subtle)",
  borderRadius: 12,
  padding: 16,
};

const statLabel: CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  color: "var(--muted)",
};

const statValue: CSSProperties = {
  fontSize: 22,
  fontWeight: 700,
  marginTop: 8,
  letterSpacing: "-0.02em",
  wordBreak: "break-word",
};

const statHint: CSSProperties = {
  margin: "8px 0 0",
  fontSize: 12,
  color: "var(--muted)",
  lineHeight: 1.4,
};
