"use client";

import { FormEvent, useState, type CSSProperties } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";
import { createClient } from "@/lib/supabase/client";

const fieldStyle: CSSProperties = {
  display: "block",
  width: "100%",
  marginTop: 6,
  marginBottom: 14,
  border: "1px solid var(--border-default)",
  borderRadius: "var(--radius-md)",
  padding: "11px 12px",
  background: "var(--growa-white)",
  color: "var(--text-primary)",
};

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") || "/cityview";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      router.replace(next);
      router.refresh();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Login failed");
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      style={{
        width: "100%",
        maxWidth: 420,
        background: "var(--surface-card)",
        border: "1px solid var(--border-subtle)",
        borderRadius: "var(--radius-lg)",
        padding: "var(--space-7)",
      }}
    >
      <div style={{ marginBottom: 22 }}>
        <Logo style={{ height: 26, width: "auto", color: "var(--growa-ink)" }} />
        <p
          className="growa-eyebrow"
          style={{ margin: "14px 0 0", color: "var(--text-secondary)" }}
        >
          CityView · Earthna
        </p>
        <p style={{ margin: "6px 0 0", fontSize: 14, color: "var(--text-secondary)" }}>
          Sign in with your Growa Gov account
        </p>
      </div>
      <label style={{ display: "block", fontSize: 13, fontWeight: 500 }}>
        Email
        <input
          required
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@earthna.qa"
          style={fieldStyle}
        />
      </label>
      <label style={{ display: "block", fontSize: 13, fontWeight: 500 }}>
        Password
        <input
          required
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••"
          style={fieldStyle}
        />
      </label>
      <Button type="submit" disabled={busy}>
        {busy ? "Signing in…" : "Sign in"}
      </Button>
      {status && (
        <p style={{ marginTop: 14, fontSize: 13, color: "var(--status-critical)", lineHeight: 1.45 }}>
          {status}
        </p>
      )}
      <p style={{ marginTop: 18, fontSize: 12, color: "var(--text-secondary)" }}>
        Powered by growagov Auth. Public signup is disabled — ask a CityView admin for an account.
      </p>
    </form>
  );
}
