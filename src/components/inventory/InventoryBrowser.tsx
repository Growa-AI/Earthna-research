"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { GreenSpaceListItem } from "@/lib/earthna/types";

export function InventoryBrowser() {
  const [q, setQ] = useState("");
  const [typology, setTypology] = useState("");
  const [rows, setRows] = useState<GreenSpaceListItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search() {
    setBusy(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (typology) params.set("typology", typology);
      const res = await fetch(`/api/inventory/search?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Search failed");
      setRows(json.items ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Search failed");
      setRows([]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name or source ID"
          style={{
            flex: 1,
            minWidth: 220,
            border: "1px solid var(--border)",
            borderRadius: 8,
            padding: "10px 12px",
          }}
        />
        <select
          value={typology}
          onChange={(e) => setTypology(e.target.value)}
          style={{ border: "1px solid var(--border)", borderRadius: 8, padding: "10px 12px" }}
        >
          <option value="">All typologies</option>
          <option value="linear_connector">Linear connector</option>
          <option value="wide_green_axis">Wide green axis</option>
          <option value="networked_green">Networked green</option>
          <option value="unclassified">Unclassified</option>
        </select>
        <Button onClick={search} disabled={busy}>
          {busy ? "Searching…" : "Search"}
        </Button>
      </div>
      {error && <p style={{ color: "var(--danger)", margin: 0 }}>{error}</p>}
      <div style={{ overflow: "auto", border: "1px solid var(--border)", borderRadius: 12 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14, background: "#fff" }}>
          <thead>
            <tr style={{ textAlign: "left", background: "#f7faf6" }}>
              <th style={{ padding: 12 }}>Name</th>
              <th>Typology</th>
              <th>Area (m²)</th>
              <th>Quality</th>
              <th>Source ID</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} style={{ padding: 16, color: "var(--muted)" }}>
                  No inventory rows yet — run search after EO publish, or import a pilot GeoJSON via
                  Data.
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id} style={{ borderTop: "1px solid var(--border)" }}>
                <td style={{ padding: 12 }}>{r.name ?? "Unnamed"}</td>
                <td>{r.typology ?? "—"}</td>
                <td>{r.area_m2 != null ? Math.round(r.area_m2).toLocaleString() : "—"}</td>
                <td>
                  <Badge tone={r.quality_flag === "validated" ? "ok" : "warn"}>
                    {r.quality_flag}
                  </Badge>
                </td>
                <td>{r.source_record_id ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
