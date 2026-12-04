import type { CSSProperties } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { getEarthnaAccess, loadWorkspaceData } from "@/lib/auth/access";
import {
  formatAreaKm2,
  formatCount,
  formatHa,
  loadDashboardData,
} from "@/lib/dashboard/loadDashboardData";
import { format, formatDistanceToNowStrict, isAfter, isBefore } from "date-fns";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function accessSummary(window: {
  starts_at: string;
  ends_at: string;
  status: string;
} | null) {
  if (!window) {
    return {
      tone: "warn" as const,
      label: "No access window",
      detail: "Ask a CityView admin to open a delivery window.",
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
  const [ctx, workspace, metrics] = await Promise.all([
    getEarthnaAccess(),
    loadWorkspaceData(),
    loadDashboardData(),
  ]);
  const access = accessSummary(workspace.accessWindow);
  const h = metrics.highlights;
  const role = ctx.access.role?.replace(/^cityview_/, "") ?? "viewer";

  return (
    <div
      style={{
        padding: "24px 24px 40px",
        maxWidth: 1180,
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
          <div style={eyebrow}>Earthna · live national snapshot</div>
          <h1 style={{ margin: "6px 0 0", fontSize: 28, letterSpacing: "-0.02em" }}>
            Green inventory dashboard
          </h1>
          <p style={{ margin: "8px 0 0", color: "var(--muted)", maxWidth: 620, lineHeight: 1.45 }}>
            Live feature counts and areas from official Qatar GIS (CGIS), plus Earthna research
            polygons when published into growagov. Cached about every hour.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Badge tone={access.tone}>{access.label}</Badge>
          <Link href="/cityview" className="g-btn g-btn--primary" style={primaryBtn}>
            Open CityView map
          </Link>
        </div>
      </header>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          gap: 12,
        }}
      >
        <Kpi
          label="Mapped parks"
          value={formatCount(h.parksCount)}
          hint={formatHa(h.parksAreaM2)}
        />
        <Kpi
          label="Vegetation polygons"
          value={formatCount(h.vegetationCount)}
          hint={formatAreaKm2(h.vegetationAreaM2)}
        />
        <Kpi
          label="Mangrove polygons"
          value={formatCount(h.mangroveCount)}
          hint={formatAreaKm2(h.mangroveAreaM2, 2)}
        />
        <Kpi
          label="Open space (land use)"
          value={formatCount(h.recreationCount)}
          hint={formatAreaKm2(h.recreationAreaM2)}
        />
        <Kpi
          label="Municipalities"
          value={formatCount(h.municipalityCount)}
          hint="Qatar admin units"
        />
        <Kpi
          label="Earthna polygons"
          value={formatCount(metrics.inventory.polygonCount)}
          hint={
            metrics.inventory.source === "earthna"
              ? formatAreaKm2(metrics.inventory.totalAreaM2)
              : "Awaiting EO publish"
          }
        />
      </div>

      <div className="cv-dash-grid" style={{ display: "grid", gridTemplateColumns: "1.35fr 0.9fr", gap: 16 }}>
        <Card
          title="Official CGIS inventory"
          action={
            <span style={{ fontSize: 11, color: "var(--muted)" }}>
              Source · services.gisqatar.org.qa
            </span>
          }
        >
          <div style={{ overflowX: "auto" }}>
            <table style={table}>
              <thead>
                <tr>
                  <th style={th}>Layer</th>
                  <th style={{ ...th, textAlign: "right" }}>Features</th>
                  <th style={{ ...th, textAlign: "right" }}>Area</th>
                </tr>
              </thead>
              <tbody>
                {metrics.cgis.map((row) => (
                  <tr key={row.key} style={{ borderTop: "1px solid var(--border-subtle)" }}>
                    <td style={td}>
                      <strong style={{ fontSize: 13 }}>{row.title}</strong>
                      {row.error ? (
                        <div style={{ fontSize: 11, color: "var(--warning)" }}>{row.error}</div>
                      ) : null}
                    </td>
                    <td style={{ ...td, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                      {formatCount(row.count)}
                    </td>
                    <td style={{ ...td, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                      {row.areaM2 != null && row.areaM2 >= 1_000_000
                        ? formatAreaKm2(row.areaM2)
                        : formatHa(row.areaM2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="Municipalities">
          <div style={{ display: "grid", gap: 8 }}>
            {metrics.municipalities.map((m) => (
              <div key={m.code || m.name} style={muniRow}>
                <div>
                  <strong style={{ fontSize: 13 }}>{m.name}</strong>
                  {m.nameAr ? (
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>{m.nameAr}</div>
                  ) : null}
                </div>
                <div style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                  <div style={{ fontSize: 13, fontWeight: 650 }}>{formatAreaKm2(m.areaM2)}</div>
                </div>
              </div>
            ))}
            {metrics.municipalities.length === 0 ? (
              <p style={{ margin: 0, color: "var(--muted)", fontSize: 13 }}>
                Could not load municipality areas from CGIS.
              </p>
            ) : null}
          </div>
        </Card>
      </div>

      <div className="cv-dash-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        <Card title="Earthna research inventory">
          {metrics.inventory.polygonCount === 0 ? (
            <div style={{ display: "grid", gap: 10 }}>
              <p style={{ margin: 0, fontSize: 13, color: "var(--muted)", lineHeight: 1.45 }}>
                No validated green-space polygons in <code>earthna.green_spaces</code> yet. Official
                CGIS counts above are live. When EO workers publish typology products, totals and
                typology mix appear here.
              </p>
              <Link href="/data" style={textLink}>
                Import validated GeoJSON →
              </Link>
            </div>
          ) : (
            <div style={{ display: "grid", gap: 10 }}>
              <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                <div>
                  <div style={statLabel}>Polygons</div>
                  <div style={{ fontSize: 22, fontWeight: 700 }}>
                    {formatCount(metrics.inventory.polygonCount)}
                  </div>
                </div>
                <div>
                  <div style={statLabel}>Total area</div>
                  <div style={{ fontSize: 22, fontWeight: 700 }}>
                    {formatAreaKm2(metrics.inventory.totalAreaM2)}
                  </div>
                </div>
              </div>
              <table style={table}>
                <thead>
                  <tr>
                    <th style={th}>Typology</th>
                    <th style={{ ...th, textAlign: "right" }}>Count</th>
                    <th style={{ ...th, textAlign: "right" }}>Area</th>
                  </tr>
                </thead>
                <tbody>
                  {metrics.inventory.byTypology.map((t) => (
                    <tr key={t.typology} style={{ borderTop: "1px solid var(--border-subtle)" }}>
                      <td style={td}>{t.typology.replaceAll("_", " ")}</td>
                      <td style={{ ...td, textAlign: "right" }}>{formatCount(t.count)}</td>
                      <td style={{ ...td, textAlign: "right" }}>{formatHa(t.areaM2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="District science (when published)">
          {metrics.districts.length === 0 ? (
            <p style={{ margin: 0, fontSize: 13, color: "var(--muted)", lineHeight: 1.45 }}>
              No rows in <code>earthna.district_stats</code> yet (green fraction, NDVI, LST,
              cooling). This table fills after thermal / framing products are published.
            </p>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={table}>
                <thead>
                  <tr>
                    <th style={th}>District</th>
                    <th style={{ ...th, textAlign: "right" }}>Green %</th>
                    <th style={{ ...th, textAlign: "right" }}>NDVI</th>
                    <th style={{ ...th, textAlign: "right" }}>LST °C</th>
                  </tr>
                </thead>
                <tbody>
                  {metrics.districts.map((d) => (
                    <tr
                      key={`${d.district_code}-${d.year}-${d.season}`}
                      style={{ borderTop: "1px solid var(--border-subtle)" }}
                    >
                      <td style={td}>
                        <strong>{d.district_name}</strong>
                        <div style={{ fontSize: 11, color: "var(--muted)" }}>
                          {[d.season, d.year].filter(Boolean).join(" · ")}
                        </div>
                      </td>
                      <td style={{ ...td, textAlign: "right" }}>
                        {d.green_fraction == null ? "—" : `${(d.green_fraction * 100).toFixed(1)}%`}
                      </td>
                      <td style={{ ...td, textAlign: "right" }}>
                        {d.mean_ndvi == null ? "—" : d.mean_ndvi.toFixed(2)}
                      </td>
                      <td style={{ ...td, textAlign: "right" }}>
                        {d.mean_lst_c == null ? "—" : d.mean_lst_c.toFixed(1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <div className="cv-dash-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16 }}>
        <Card title="Your session">
          <dl style={dl}>
            {[
              ["Email", ctx.email ?? "—"],
              ["Role", role],
              ["Access", access.detail],
              ["Catalogue modes", String(workspace.layers.length)],
            ].map(([k, v]) => (
              <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                <dt style={{ color: "var(--muted)", margin: 0 }}>{k}</dt>
                <dd style={{ margin: 0, textAlign: "right" }}>{v}</dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card title="Study areas">
          <div style={{ display: "grid", gap: 8 }}>
            {workspace.studyAreas.map((a) => (
              <div key={a.id} style={muniRow}>
                <div>
                  <strong style={{ fontSize: 13 }}>{a.name}</strong>
                  <div style={{ fontSize: 12, color: "var(--muted)" }}>{a.kind}</div>
                </div>
                <Badge tone={a.is_official ? "ok" : "warn"}>
                  {a.is_official ? "official" : "preliminary"}
                </Badge>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Shortcuts">
          <div style={{ display: "grid", gap: 8 }}>
            {[
              ["/cityview", "CityView map", "Inspect CGIS + satellite layers"],
              ["/inventory", "Inventory search", "Query published Earthna polygons"],
              ["/data", "Data tools", "Import / export / CGIS links"],
            ].map(([href, title, blurb]) => (
              <Link key={href} href={href} style={shortcut}>
                <strong style={{ fontSize: 13 }}>{title}</strong>
                <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2 }}>{blurb}</div>
              </Link>
            ))}
          </div>
        </Card>
      </div>

      <p style={{ margin: 0, fontSize: 11, color: "var(--muted)" }}>
        Snapshot fetched {format(new Date(metrics.fetchedAt), "dd MMM yyyy HH:mm")} UTC · CGIS
        responses revalidate hourly
      </p>
    </div>
  );
}

function Kpi({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div style={statCard}>
      <div style={statLabel}>{label}</div>
      <div style={statValue}>{value}</div>
      <p style={statHint}>{hint}</p>
    </div>
  );
}

const eyebrow: CSSProperties = {
  fontSize: 10,
  fontWeight: 700,
  letterSpacing: "0.14em",
  textTransform: "uppercase",
  color: "var(--muted)",
};

const primaryBtn: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  height: 42,
  padding: "0 18px",
  borderRadius: 999,
  fontWeight: 650,
  fontSize: 14,
};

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
  fontSize: 26,
  fontWeight: 700,
  marginTop: 8,
  letterSpacing: "-0.02em",
  fontVariantNumeric: "tabular-nums",
};

const statHint: CSSProperties = {
  margin: "8px 0 0",
  fontSize: 12,
  color: "var(--muted)",
  lineHeight: 1.4,
};

const table: CSSProperties = {
  width: "100%",
  borderCollapse: "collapse",
  fontSize: 13,
};

const th: CSSProperties = {
  textAlign: "left",
  padding: "6px 0 10px",
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: "0.06em",
  textTransform: "uppercase",
  color: "var(--muted)",
};

const td: CSSProperties = {
  padding: "10px 0",
  verticalAlign: "top",
};

const muniRow: CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  gap: 12,
  alignItems: "center",
  padding: "10px 12px",
  border: "1px solid var(--border-subtle)",
  borderRadius: 10,
};

const dl: CSSProperties = {
  margin: 0,
  display: "grid",
  gap: 10,
  fontSize: 13,
};

const textLink: CSSProperties = {
  fontSize: 13,
  fontWeight: 650,
  color: "var(--growa-ink)",
};

const shortcut: CSSProperties = {
  display: "block",
  padding: "12px",
  borderRadius: 10,
  border: "1px solid var(--border-subtle)",
  background: "var(--growa-stone-50)",
};
