import { Suspense, type CSSProperties } from "react";
import { LoginForm } from "./LoginForm";

export default function LoginPage() {
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: 24,
        position: "relative",
        background: "var(--growa-stone-50)",
      }}
    >
      <div
        aria-hidden
        className="growa-square-grid"
        style={
          {
            position: "absolute",
            inset: 0,
            opacity: 0.4,
            "--dot-color": "var(--growa-stone-200)",
            "--dot-step": "28px",
            "--dot-size": "2px",
          } as CSSProperties
        }
      />
      <div style={{ position: "relative", width: "100%", display: "grid", placeItems: "center" }}>
        <Suspense fallback={<div style={{ color: "var(--text-secondary)" }}>Loading…</div>}>
          <LoginForm />
        </Suspense>
      </div>
    </div>
  );
}
