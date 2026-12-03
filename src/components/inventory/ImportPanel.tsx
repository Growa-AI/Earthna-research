"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";

export function ImportPanel({ enabled }: { enabled: boolean }) {
  const [message, setMessage] = useState<string | null>(null);

  if (!enabled) {
    return (
      <p style={{ margin: 0, color: "var(--muted)", fontSize: 14 }}>
        Import requires analyst role or higher.
      </p>
    );
  }

  return (
    <div style={{ display: "grid", gap: 10 }}>
      <p style={{ margin: 0, fontSize: 13, color: "var(--muted)", lineHeight: 1.45 }}>
        Upload a WGS84 FeatureCollection with Polygon/MultiPolygon geometries and properties such as
        typology, canopy_pct, cooling_delta_c, dpc_pct. Server-side staging into earthna.green_spaces
        is wired for the next EO/admin pass; this control validates the client payload shape now.
      </p>
      <input
        type="file"
        accept="application/geo+json,.geojson,.json"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          try {
            const text = await file.text();
            const json = JSON.parse(text);
            if (json.type !== "FeatureCollection" || !Array.isArray(json.features)) {
              throw new Error("Expected a GeoJSON FeatureCollection");
            }
            setMessage(`Validated ${json.features.length} features in ${file.name}. Staging API next.`);
          } catch (err) {
            setMessage(err instanceof Error ? err.message : "Invalid GeoJSON");
          }
        }}
      />
      <Button
        variant="secondary"
        onClick={() =>
          setMessage("Use a validated project GeoJSON. No synthetic values are invented.")
        }
      >
        Schema reminder
      </Button>
      {message && <p style={{ margin: 0, fontSize: 13, color: "var(--muted)" }}>{message}</p>}
    </div>
  );
}
