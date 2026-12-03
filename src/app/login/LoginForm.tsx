"use client";

import { FormEvent, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";
import { createClient } from "@/lib/supabase/client";

export function LoginForm() {
  const params = useSearchParams();
  const next = params.get("next") || "/cityview";
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      const supabase = createClient();
      const origin = window.location.origin;
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
        },
      });
      if (error) throw error;
      setStatus("Check your email for the magic link. Access requires Earthna membership.");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Login failed");
    } finally {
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
          Invite-only sign in
        </p>
      </div>
      <label
        style={{
          display: "block",
          fontSize: 13,
          fontWeight: "var(--fw-medium)" as unknown as number,
        }}
      >
        Work email
        <input
          required
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@earthna.qa"
          style={{
            display: "block",
            width: "100%",
            marginTop: 6,
            marginBottom: 14,
            border: "1px solid var(--border-default)",
            borderRadius: "var(--radius-md)",
            padding: "11px 12px",
            background: "var(--growa-white)",
            color: "var(--text-primary)",
          }}
        />
      </label>
      <Button type="submit" disabled={busy}>
        {busy ? "Sending…" : "Send magic link"}
      </Button>
      {status && (
        <p style={{ marginTop: 14, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.45 }}>
          {status}
        </p>
      )}
      <p style={{ marginTop: 18, fontSize: 12, color: "var(--text-secondary)" }}>
        Powered by growagov Auth. Public signup is disabled — ask a CityView admin for an invite.
      </p>
    </form>
  );
}
