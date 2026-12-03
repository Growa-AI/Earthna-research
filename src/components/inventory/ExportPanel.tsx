"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";

export function ExportPanel({ enabled }: { enabled: boolean }) {
  const [jobType, setJobType] = useState("geojson");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function requestExport() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ job_type: jobType }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Export failed");
      setMessage(`Queued job ${json.id} (${json.status}).`);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Export failed");
    } finally {
      setBusy(false);
    }
  }

  if (!enabled) {
    return (
      <p style={{ margin: 0, color: "var(--muted)", fontSize: 14 }}>
        Export requires analyst role or higher.
      </p>
    );
  }

  return (
    <div style={{ display: "grid", gap: 10 }}>
      <select
        value={jobType}
        onChange={(e) => setJobType(e.target.value)}
        style={{ border: "1px solid var(--border)", borderRadius: 8, padding: 10 }}
      >
        <option value="geojson">GeoJSON package</option>
        <option value="geopackage">GeoPackage</option>
        <option value="metadata_json">Analysis metadata JSON</option>
        <option value="report_bundle">Report bundle</option>
      </select>
      <Button onClick={requestExport} disabled={busy}>
        {busy ? "Queueing…" : "Request export"}
      </Button>
      {message && <p style={{ margin: 0, fontSize: 13, color: "var(--muted)" }}>{message}</p>}
    </div>
  );
}
