"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import {
  CITYVIEW_ROLES,
  type CityViewGrantRole,
  type RegisteredAccount,
} from "@/lib/earthna/roles";

function membershipTone(status: string | null | undefined): "ok" | "warn" | "neutral" {
  if (status === "active") return "ok";
  if (status === "invited") return "warn";
  return "neutral";
}

export function AccountAccessPanel({ currentUserId }: { currentUserId: string | null }) {
  const [accounts, setAccounts] = useState<RegisteredAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "none">("all");
  const [draftRoles, setDraftRoles] = useState<Record<string, CityViewGrantRole>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/accounts", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load accounts");
      const rows = (json.accounts ?? []) as RegisteredAccount[];
      setAccounts(rows);
      const next: Record<string, CityViewGrantRole> = {};
      for (const row of rows) {
        next[row.user_id] =
          (CITYVIEW_ROLES.find((r) => r.id === row.role)?.id as CityViewGrantRole | undefined) ??
          "cityview_viewer";
      }
      setDraftRoles(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load accounts");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return accounts.filter((a) => {
      if (filter === "active" && a.membership_status !== "active") return false;
      if (filter === "none" && a.membership_status === "active") return false;
      if (!q) return true;
      return (
        (a.email ?? "").toLowerCase().includes(q) ||
        (a.full_name ?? "").toLowerCase().includes(q) ||
        (a.role ?? "").toLowerCase().includes(q)
      );
    });
  }, [accounts, filter, query]);

  async function setAccess(userId: string, role: CityViewGrantRole, status: "active" | "inactive") {
    setBusyId(userId);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch("/api/admin/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, role, status }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Update failed");
      setNotice(
        status === "active"
          ? `Access granted · ${role.replace(/^cityview_/, "")}`
          : "Access revoked",
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusyId(null);
    }
  }

  const activeCount = accounts.filter((a) => a.membership_status === "active").length;

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 10,
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <p style={{ margin: 0, fontSize: 13, color: "var(--muted)", maxWidth: 560, lineHeight: 1.45 }}>
          Registered growagov accounts appear here. Grant CityView access by choosing a role, or
          revoke to deactivate membership.
        </p>
        <Badge tone="info">
          {activeCount} active / {accounts.length} registered
        </Badge>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search email or name…"
          style={{
            flex: "1 1 220px",
            border: "1px solid var(--border-default)",
            borderRadius: 8,
            padding: "9px 10px",
          }}
        />
        <div style={{ display: "flex", gap: 4, background: "var(--growa-stone-100)", borderRadius: 10, padding: 4 }}>
          {(
            [
              ["all", "All"],
              ["active", "With access"],
              ["none", "No access"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              style={{
                border: 0,
                borderRadius: 8,
                padding: "8px 12px",
                fontSize: 12,
                fontWeight: 650,
                cursor: "pointer",
                background: filter === id ? "var(--growa-ink)" : "transparent",
                color: filter === id ? "#fff" : "var(--text-secondary)",
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="g-btn g-btn--ghost"
          style={{
            height: 38,
            padding: "0 14px",
            borderRadius: 999,
            border: "1px solid var(--border-default)",
            background: "#fff",
            cursor: "pointer",
            fontWeight: 600,
            fontSize: 13,
          }}
        >
          Refresh
        </button>
      </div>

      {error ? (
        <div
          style={{
            padding: "10px 12px",
            borderRadius: 8,
            background: "var(--warning-soft, #FBF6E4)",
            color: "var(--warning-strong, #7A5E0F)",
            fontSize: 13,
          }}
        >
          {error}
        </div>
      ) : null}
      {notice ? (
        <div
          style={{
            padding: "10px 12px",
            borderRadius: 8,
            background: "color-mix(in srgb, var(--growa-sage) 16%, #fff)",
            fontSize: 13,
          }}
        >
          {notice}
        </div>
      ) : null}

      {loading ? (
        <p style={{ margin: 0, color: "var(--muted)", fontSize: 13 }}>Loading registered accounts…</p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: "left", color: "var(--muted)" }}>
                <th style={{ padding: "8px 8px 10px 0" }}>Account</th>
                <th style={{ padding: "8px 8px 10px" }}>Access</th>
                <th style={{ padding: "8px 8px 10px" }}>Role</th>
                <th style={{ padding: "8px 0 10px" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={4} style={{ padding: "14px 0", color: "var(--muted)" }}>
                    No accounts match this filter.
                  </td>
                </tr>
              )}
              {filtered.map((a) => {
                const role = draftRoles[a.user_id] ?? "cityview_viewer";
                const isSelf = currentUserId != null && a.user_id === currentUserId;
                const hasAccess = a.membership_status === "active";
                const busy = busyId === a.user_id;
                return (
                  <tr key={a.user_id} style={{ borderTop: "1px solid var(--border-subtle)" }}>
                    <td style={{ padding: "12px 12px 12px 0", verticalAlign: "top" }}>
                      <strong style={{ display: "block" }}>{a.full_name || "—"}</strong>
                      <span style={{ color: "var(--muted)" }}>{a.email || a.user_id}</span>
                      {isSelf ? (
                        <div style={{ marginTop: 4 }}>
                          <Badge tone="info">you</Badge>
                        </div>
                      ) : null}
                    </td>
                    <td style={{ padding: 12, verticalAlign: "top" }}>
                      <Badge tone={membershipTone(a.membership_status)}>
                        {a.membership_status ?? "no access"}
                      </Badge>
                    </td>
                    <td style={{ padding: 12, verticalAlign: "top" }}>
                      <select
                        value={role}
                        disabled={busy}
                        onChange={(e) =>
                          setDraftRoles((prev) => ({
                            ...prev,
                            [a.user_id]: e.target.value as CityViewGrantRole,
                          }))
                        }
                        style={{
                          width: "100%",
                          minWidth: 150,
                          border: "1px solid var(--border-default)",
                          borderRadius: 8,
                          padding: "8px 10px",
                          background: "#fff",
                        }}
                      >
                        {CITYVIEW_ROLES.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td style={{ padding: "12px 0", verticalAlign: "top" }}>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void setAccess(a.user_id, role, "active")}
                          style={{
                            border: 0,
                            borderRadius: 999,
                            padding: "8px 12px",
                            background: "var(--growa-ink)",
                            color: "#fff",
                            fontWeight: 650,
                            fontSize: 12,
                            cursor: busy ? "wait" : "pointer",
                            opacity: busy ? 0.7 : 1,
                          }}
                        >
                          {hasAccess ? "Update" : "Grant access"}
                        </button>
                        <button
                          type="button"
                          disabled={busy || !a.membership_id || a.membership_status === "inactive"}
                          onClick={() => void setAccess(a.user_id, role, "inactive")}
                          style={{
                            border: "1px solid var(--border-default)",
                            borderRadius: 999,
                            padding: "8px 12px",
                            background: "#fff",
                            color: "var(--growa-ink)",
                            fontWeight: 650,
                            fontSize: 12,
                            cursor: busy ? "wait" : "pointer",
                            opacity:
                              busy || !a.membership_id || a.membership_status === "inactive"
                                ? 0.45
                                : 1,
                          }}
                        >
                          Revoke
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
