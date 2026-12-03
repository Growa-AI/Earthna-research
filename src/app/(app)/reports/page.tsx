import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { loadWorkspaceData } from "@/lib/auth/access";

export default async function ReportsPage() {
  const data = await loadWorkspaceData();

  return (
    <div style={{ padding: 24, maxWidth: 900, margin: "0 auto", display: "grid", gap: 16 }}>
      <div>
        <h1 style={{ margin: 0, fontSize: 28 }}>Reports & methodology</h1>
        <p style={{ margin: "8px 0 0", color: "var(--muted)" }}>
          Phase 1 report and methodology packages are stored in the earthna-reports bucket once
          published.
        </p>
      </div>

      <Card title="Linked product releases">
        <div style={{ display: "grid", gap: 10 }}>
          {data.releases.map((r) => (
            <div
              key={r.id}
              style={{ border: "1px solid var(--border)", borderRadius: 8, padding: 12 }}
            >
              <strong>{r.title}</strong>
              <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 4 }}>
                {r.methodology_ref ?? "No methodology ref yet"} · {r.status} · v{r.version}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Documentation in repo">
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Button href="https://github.com/Growa-AI/Earthna-research/blob/cursor/productization-plan-247e/docs/PRODUCTIZATION.md" variant="secondary">
            Productization plan
          </Button>
          <Button href="https://github.com/Growa-AI/Earthna-research/blob/cursor/productization-plan-247e/docs/APP.md" variant="secondary">
            App guide
          </Button>
        </div>
      </Card>
    </div>
  );
}
