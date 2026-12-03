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
        background: "#fff",
        border: "1px solid var(--border)",
        borderRadius: 14,
        padding: 24,
      }}
    >
      <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 18 }}>
        <Logo />
        <div>
          <div style={{ fontWeight: 800, color: "#216341" }}>CityView</div>
          <div style={{ fontSize: 12, color: "var(--muted)" }}>Earthna invite-only sign in</div>
        </div>
      </div>
      <label style={{ display: "block", fontSize: 13, fontWeight: 650 }}>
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
            border: "1px solid var(--border)",
            borderRadius: 8,
            padding: "11px 12px",
          }}
        />
      </label>
      <Button type="submit" disabled={busy}>
        {busy ? "Sending…" : "Send magic link"}
      </Button>
      {status && (
        <p style={{ marginTop: 14, fontSize: 13, color: "var(--muted)", lineHeight: 1.45 }}>
          {status}
        </p>
      )}
      <p style={{ marginTop: 18, fontSize: 12, color: "var(--muted)" }}>
        Powered by growagov Auth. Public signup is disabled — ask a CityView admin for an invite.
      </p>
    </form>
  );
}
