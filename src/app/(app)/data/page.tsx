import { Card } from "@/components/ui/Card";
import { ExportPanel } from "@/components/inventory/ExportPanel";
import { ImportPanel } from "@/components/inventory/ImportPanel";
import { canExport, getEarthnaAccess } from "@/lib/auth/access";
import { CGIS_SOURCES, officialUrl } from "@/lib/cgis/sources";

export default async function DataPage() {
  const ctx = await getEarthnaAccess();
  const allowExport = canExport(ctx.access.role) || ctx.access.is_platform_admin;

  return (
    <div style={{ padding: 24, maxWidth: 1100, margin: "0 auto", display: "grid", gap: 16 }}>
      <div>
        <h1 style={{ margin: 0, fontSize: 28 }}>Data</h1>
        <p style={{ margin: "8px 0 0", color: "var(--muted)" }}>
          Import validated research GeoJSON, request exports, and inspect official CGIS endpoints.
        </p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        <Card title="Import validated GeoJSON">
          <ImportPanel enabled={allowExport} />
        </Card>
        <Card title="Export jobs">
          <ExportPanel enabled={allowExport} />
        </Card>
      </div>

      <Card title="Official CGIS sources">
        <div style={{ display: "grid", gap: 8 }}>
          {CGIS_SOURCES.map((s) => (
            <a
              key={s.key}
              href={officialUrl(s.path)}
              target="_blank"
              rel="noreferrer"
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 12,
                padding: "10px 12px",
                border: "1px solid var(--border)",
                borderRadius: 8,
                fontSize: 14,
              }}
            >
              <span>{s.title}</span>
              <span style={{ color: "var(--muted)" }}>{s.path}</span>
            </a>
          ))}
        </div>
      </Card>
    </div>
  );
}
