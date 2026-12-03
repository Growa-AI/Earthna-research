import type { CSSProperties } from "react";
import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";

export default function HomePage() {
  return (
    <div
      style={{
        minHeight: "100vh",
        position: "relative",
        background: "var(--growa-stone-50)",
        overflow: "hidden",
      }}
    >
      <div
        aria-hidden
        className="growa-square-grid"
        style={
          {
            position: "absolute",
            inset: 0,
            opacity: 0.55,
            "--dot-color": "var(--growa-stone-200)",
            "--dot-step": "32px",
            "--dot-size": "2px",
          } as CSSProperties
        }
      />
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: "0 0 auto 0",
          height: "42vh",
          background:
            "linear-gradient(180deg, var(--growa-cream) 0%, transparent 100%)",
          opacity: 0.55,
          pointerEvents: "none",
        }}
      />

      <header
        style={{
          position: "relative",
          maxWidth: "var(--container-max)",
          margin: "0 auto",
          padding: "28px var(--gutter-page)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Logo style={{ height: 28, width: "auto", color: "var(--growa-ink)" }} />
        <Button href="/login" variant="secondary">
          Sign in
        </Button>
      </header>

      <main
        style={{
          position: "relative",
          maxWidth: "var(--container-max)",
          margin: "0 auto",
          padding: "48px var(--gutter-page) 80px",
        }}
      >
        <p className="growa-eyebrow" style={{ margin: 0, color: "var(--growa-sage-700)" }}>
          Earthna · Urban Green Spaces
        </p>
        <h1
          className="growa-figure"
          style={{
            margin: "16px 0 0",
            fontSize: "var(--text-display-1)",
            color: "var(--growa-ink)",
            maxWidth: 780,
          }}
        >
          CityView
        </h1>
        <p
          style={{
            margin: "18px 0 0",
            fontSize: "var(--text-subheading)",
            color: "var(--text-secondary)",
            maxWidth: "var(--measure-narrow)",
            lineHeight: "var(--lh-body)",
          }}
        >
          National GIS inventory, environmental intelligence and research products for Qatar —
          secured on Growa Gov authentication and the growagov data platform.
        </p>
        <div style={{ display: "flex", gap: 12, marginTop: 28, flexWrap: "wrap" }}>
          <Button href="/login">Enter workspace</Button>
          <Button href="/dashboard" variant="outline">
            Open dashboard
          </Button>
        </div>

        <hr className="growa-dotted-rule" style={{ margin: "56px 0 32px" }} />

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: "var(--space-7)",
          }}
        >
          {[
            ["3D workspace", "Esri WebScene with thematic layers and national inventory search"],
            ["growagov tenant", "Invite-only Earthna org, roles, RLS and 6-month access windows"],
            ["Research products", "Versioned inventory, UHI and connectivity releases — not browser previews"],
          ].map(([t, d]) => (
            <div key={t}>
              <h2
                style={{
                  margin: 0,
                  fontSize: "var(--text-heading)",
                  fontWeight: "var(--fw-demibold)" as unknown as number,
                  letterSpacing: "var(--ls-heading)",
                }}
              >
                {t}
              </h2>
              <p
                style={{
                  margin: "8px 0 0",
                  color: "var(--text-secondary)",
                  fontSize: "var(--text-body-sm)",
                  lineHeight: "var(--lh-body)",
                  maxWidth: "var(--measure-narrow)",
                }}
              >
                {d}
              </p>
            </div>
          ))}
        </div>

        <p style={{ marginTop: 40, fontSize: 13, color: "var(--text-secondary)" }}>
          Prototype reference retained at{" "}
          <Link href="/api/health" style={{ color: "var(--link)", fontWeight: 500 }}>
            /api/health
          </Link>
          . V18 HTML lives under <code>prototype/</code>.
        </p>
      </main>
    </div>
  );
}
