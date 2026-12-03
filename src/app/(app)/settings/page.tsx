import { Card } from "@/components/ui/Card";
import { ESRI } from "@/lib/esri/config";
import { getEarthnaAccess } from "@/lib/auth/access";

export default async function SettingsPage() {
  const ctx = await getEarthnaAccess();

  return (
    <div style={{ padding: 24, maxWidth: 900, margin: "0 auto", display: "grid", gap: 16 }}>
      <div>
        <h1 style={{ margin: 0, fontSize: 28 }}>Settings</h1>
        <p style={{ margin: "8px 0 0", color: "var(--muted)" }}>
          Scene and service configuration. API keys stay on the server — never in the browser bundle.
        </p>
      </div>

      <Card title="Account">
        <dl style={{ margin: 0, display: "grid", gap: 8, fontSize: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
            <dt style={{ color: "var(--muted)" }}>Email</dt>
            <dd style={{ margin: 0 }}>{ctx.email}</dd>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
            <dt style={{ color: "var(--muted)" }}>Role</dt>
            <dd style={{ margin: 0 }}>{ctx.access.role ?? "—"}</dd>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
            <dt style={{ color: "var(--muted)" }}>Organization</dt>
            <dd style={{ margin: 0 }}>{ctx.access.organization_id ?? "—"}</dd>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
            <dt style={{ color: "var(--muted)" }}>Demo mode</dt>
            <dd style={{ margin: 0 }}>{ctx.demo ? "on" : "off"}</dd>
          </div>
        </dl>
      </Card>

      <Card title="ArcGIS scene">
        <dl style={{ margin: 0, display: "grid", gap: 8, fontSize: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
            <dt style={{ color: "var(--muted)" }}>SDK</dt>
            <dd style={{ margin: 0 }}>{ESRI.sdkVersion}</dd>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
            <dt style={{ color: "var(--muted)" }}>WebScene item</dt>
            <dd style={{ margin: 0, fontFamily: "monospace", fontSize: 12 }}>
              {ESRI.defaultWebSceneId}
            </dd>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
            <dt style={{ color: "var(--muted)" }}>Server ESRI key</dt>
            <dd style={{ margin: 0 }}>{process.env.ESRI_API_KEY ? "configured" : "missing"}</dd>
          </div>
        </dl>
      </Card>

      <Card title="Supabase (growagov)">
        <p style={{ margin: 0, fontSize: 14, color: "var(--muted)", lineHeight: 1.5 }}>
          Project URL: {process.env.NEXT_PUBLIC_SUPABASE_URL}
          <br />
          Schema: earthna.* with public API wrappers. Auth sessions use @supabase/ssr cookies.
        </p>
      </Card>
    </div>
  );
}
