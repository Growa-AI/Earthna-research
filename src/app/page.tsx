import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";

export default function HomePage() {
  return (
    <div
      style={{
        minHeight: "100vh",
        background:
          "radial-gradient(1200px 500px at 10% -10%, #dfead6 0%, transparent 55%), radial-gradient(900px 400px at 90% 0%, #eef4c9 0%, transparent 50%), var(--bg)",
      }}
    >
      <header
        style={{
          maxWidth: 1100,
          margin: "0 auto",
          padding: "28px 24px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <Logo size={36} />
          <strong style={{ letterSpacing: 2, color: "#216341" }}>GROWA</strong>
        </div>
        <Button href="/login" variant="secondary">
          Sign in
        </Button>
      </header>

      <main style={{ maxWidth: 1100, margin: "0 auto", padding: "48px 24px 80px" }}>
        <p
          style={{
            margin: 0,
            fontSize: 12,
            fontWeight: 800,
            letterSpacing: 1.6,
            textTransform: "uppercase",
            color: "var(--sage)",
          }}
        >
          Earthna · Urban Green Spaces
        </p>
        <h1
          style={{
            margin: "14px 0 0",
            fontSize: "clamp(40px, 7vw, 72px)",
            lineHeight: 0.95,
            letterSpacing: -1.8,
            maxWidth: 780,
          }}
        >
          CityView
        </h1>
        <p
          style={{
            margin: "18px 0 0",
            fontSize: 18,
            color: "var(--muted)",
            maxWidth: 560,
            lineHeight: 1.5,
          }}
        >
          National GIS inventory, environmental intelligence and research products for Qatar —
          secured on Growa Gov authentication and the growagov data platform.
        </p>
        <div style={{ display: "flex", gap: 12, marginTop: 28, flexWrap: "wrap" }}>
          <Button href="/login">Enter workspace</Button>
          <Button href="/dashboard" variant="secondary">
            Open dashboard
          </Button>
        </div>

        <div
          style={{
            marginTop: 56,
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: 14,
          }}
        >
          {[
            ["3D workspace", "Esri WebScene with thematic layers and national inventory search"],
            ["growagov tenant", "Invite-only Earthna org, roles, RLS and 6-month access windows"],
            ["Research products", "Versioned inventory, UHI and connectivity releases — not browser previews"],
          ].map(([t, d]) => (
            <div
              key={t}
              style={{
                background: "rgba(255,255,255,0.8)",
                border: "1px solid var(--border)",
                borderRadius: 14,
                padding: 18,
              }}
            >
              <h2 style={{ margin: 0, fontSize: 16 }}>{t}</h2>
              <p style={{ margin: "8px 0 0", color: "var(--muted)", fontSize: 14, lineHeight: 1.45 }}>
                {d}
              </p>
            </div>
          ))}
        </div>

        <p style={{ marginTop: 40, fontSize: 13, color: "var(--muted)" }}>
          Prototype reference retained at{" "}
          <Link href="/api/health" style={{ color: "var(--sage)" }}>
            /api/health
          </Link>
          . V18 HTML lives under <code>prototype/</code>.
        </p>
      </main>
    </div>
  );
}
