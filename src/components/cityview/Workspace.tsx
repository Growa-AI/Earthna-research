"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { Legend } from "@/components/cityview/Legend";
import { Badge } from "@/components/ui/Badge";
import { legendForMode } from "@/lib/cityview/legends";
import type { LayerCatalogueRow, StudyAreaRow } from "@/lib/earthna/types";

const CityViewMap = dynamic(
  () => import("./CityViewMap").then((m) => m.CityViewMap),
  {
    ssr: false,
    loading: () => (
      <div style={{ height: "100%", display: "grid", placeItems: "center", color: "var(--muted)" }}>
        Preparing 3D workspace…
      </div>
    ),
  },
);

export function Workspace({
  layers,
  studyAreas,
  role,
}: {
  layers: LayerCatalogueRow[];
  studyAreas: StudyAreaRow[];
  role: string | null;
}) {
  // Match V18: start on official green inventory over Doha 3D, not empty city mode.
  const preferred =
    layers.find((l) => l.mode_id === "gov_green")?.mode_id ??
    layers.find((l) => l.mode_id === "city")?.mode_id ??
    layers[0]?.mode_id ??
    "gov_green";
  const [modeId, setModeId] = useState<string | null>(preferred);
  const [scope, setScope] = useState<"doha" | "qatar">("doha");
  const [panel, setPanel] = useState<"layers" | "bounds" | "time" | "display" | "data">("layers");
  const [year, setYear] = useState(2024);
  const [season, setSeason] = useState("summer");
  const [opacity, setOpacity] = useState(55);
  const [groundEdges, setGroundEdges] = useState(true);
  const [buildingEdges, setBuildingEdges] = useState(true);
  const [edgeWidth, setEdgeWidth] = useState(2.4);
  const [query, setQuery] = useState("");
  const [esriToken, setEsriToken] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/esri/token")
      .then((r) => r.json())
      .then((j) => {
        if (!cancelled) setEsriToken(j.token ?? null);
      })
      .catch(() => {
        if (!cancelled) setEsriToken(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const active = useMemo(
    () => (modeId ? layers.find((l) => l.mode_id === modeId) ?? null : null),
    [layers, modeId],
  );

  const legendItems = useMemo(() => legendForMode(modeId), [modeId]);

  function toggleMode(id: string) {
    setModeId((prev) => (prev === id ? null : id));
  }

  const filtered = layers.filter(
    (l) =>
      !query ||
      l.name.toLowerCase().includes(query.toLowerCase()) ||
      l.group_name.toLowerCase().includes(query.toLowerCase()),
  );

  const groups = [...new Set(filtered.map((l) => l.group_name))];

  return (
    <div
      className="cityview-workspace"
      style={{
        display: "grid",
        gridTemplateColumns: "280px minmax(0, 1fr) 300px",
        height: "calc(100vh - 64px)",
        gap: 0,
      }}
    >
      <aside style={{ borderRight: "1px solid var(--border)", background: "#fff", overflow: "auto" }}>
        <div style={{ padding: 14, borderBottom: "1px solid var(--border)" }}>
          <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
            {(["layers", "bounds", "time", "display", "data"] as const).map((id) => (
              <button
                key={id}
                onClick={() => setPanel(id)}
                style={{
                  flex: 1,
                  border: "1px solid var(--border)",
                  borderRadius: 7,
                  padding: "7px 4px",
                  fontSize: 11,
                  fontWeight: 700,
                  textTransform: "capitalize",
                  background: panel === id ? "var(--growa-ink)" : "#fff",
                  color: panel === id ? "#fff" : "var(--ink)",
                  cursor: "pointer",
                }}
              >
                {id}
              </button>
            ))}
          </div>
          {panel === "layers" && (
            <>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search layers"
                style={{
                  width: "100%",
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  padding: "9px 10px",
                  marginBottom: 10,
                }}
              />
              {groups.map((g) => (
                <div key={g} style={{ marginBottom: 12 }}>
                  <div
                    style={{
                      fontSize: 10,
                      fontWeight: 800,
                      letterSpacing: 1,
                      textTransform: "uppercase",
                      color: "var(--muted)",
                      marginBottom: 6,
                    }}
                  >
                    {g}
                  </div>
                  {filtered
                    .filter((l) => l.group_name === g)
                    .map((l) => (
                      <button
                        key={l.id}
                        onClick={() => toggleMode(l.mode_id)}
                        aria-pressed={modeId === l.mode_id}
                        title={
                          modeId === l.mode_id
                            ? "Click to turn layer off"
                            : "Click to turn layer on"
                        }
                        style={{
                          width: "100%",
                          textAlign: "left",
                          border: "1px solid var(--border)",
                          borderRadius: 8,
                          padding: 10,
                          marginBottom: 6,
                          background: modeId === l.mode_id ? "var(--growa-cream)" : "#fff",
                          cursor: "pointer",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                          <strong style={{ fontSize: 13 }}>{l.name}</strong>
                          <span
                            style={{
                              width: 10,
                              height: 10,
                              borderRadius: 2,
                              background: l.color,
                              marginTop: 4,
                            }}
                          />
                        </div>
                        <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 4 }}>
                          {l.tag} · {l.status}
                        </div>
                      </button>
                    ))}
                </div>
              ))}
            </>
          )}
          {panel === "bounds" && (
            <div style={{ display: "grid", gap: 8 }}>
              {studyAreas.map((a) => (
                <div
                  key={a.id}
                  style={{ border: "1px solid var(--border)", borderRadius: 8, padding: 10 }}
                >
                  <strong style={{ fontSize: 13 }}>{a.name}</strong>
                  <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 4 }}>
                    {a.kind} · {a.is_official ? "official" : "preliminary"}
                  </div>
                  {a.notes && (
                    <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 6 }}>{a.notes}</div>
                  )}
                </div>
              ))}
            </div>
          )}
          {panel === "time" && (
            <div style={{ display: "grid", gap: 12 }}>
              <label style={{ fontSize: 12, fontWeight: 650 }}>
                Year
                <input
                  type="number"
                  min={2017}
                  max={2026}
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  style={{
                    display: "block",
                    width: "100%",
                    marginTop: 6,
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    padding: 9,
                  }}
                />
              </label>
              <label style={{ fontSize: 12, fontWeight: 650 }}>
                Season
                <select
                  value={season}
                  onChange={(e) => setSeason(e.target.value)}
                  style={{
                    display: "block",
                    width: "100%",
                    marginTop: 6,
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    padding: 9,
                  }}
                >
                  <option value="summer">Summer</option>
                  <option value="winter">Winter</option>
                  <option value="annual">Annual</option>
                </select>
              </label>
              <p style={{ fontSize: 12, color: "var(--muted)", margin: 0 }}>
                Time windows apply to satellite/thermal product layers. CGIS layers are current
                published records.
              </p>
            </div>
          )}
          {panel === "display" && (
            <div style={{ display: "grid", gap: 12 }}>
              <label style={{ fontSize: 12, fontWeight: 650 }}>
                Thematic opacity ({opacity}%)
                <input
                  type="range"
                  min={20}
                  max={100}
                  value={opacity}
                  onChange={(e) => setOpacity(Number(e.target.value))}
                  style={{ width: "100%", marginTop: 8 }}
                />
              </label>
              <label style={{ fontSize: 12, fontWeight: 650 }}>
                Edge weight ({edgeWidth.toFixed(1)})
                <input
                  type="range"
                  min={0.7}
                  max={3}
                  step={0.1}
                  value={edgeWidth}
                  onChange={(e) => setEdgeWidth(Number(e.target.value))}
                  style={{ width: "100%", marginTop: 8 }}
                />
              </label>
              <label className="check" style={{ fontSize: 13, display: "flex", gap: 8, alignItems: "center" }}>
                <input
                  type="checkbox"
                  checked={buildingEdges}
                  onChange={(e) => setBuildingEdges(e.target.checked)}
                />
                Black 3D building edges
              </label>
              <label className="check" style={{ fontSize: 13, display: "flex", gap: 8, alignItems: "center" }}>
                <input
                  type="checkbox"
                  checked={groundEdges}
                  onChange={(e) => setGroundEdges(e.target.checked)}
                />
                Black roads, park/green outlines &amp; water edges
              </label>
              <p style={{ fontSize: 12, color: "var(--muted)", margin: 0 }}>
                Ground plane stays Esri satellite (slightly visible). PC intelligence uses
                Growa guided SFIM+HPA super-resolution (Esri structure + Sentinel color).
              </p>
            </div>
          )}
          {panel === "data" && (
            <div style={{ display: "grid", gap: 10, fontSize: 13, color: "var(--muted)" }}>
              <p style={{ margin: 0 }}>
                Validated research products are published into <code>earthna.*</code> on growagov.
                Live CGIS/Esri remain reference layers until EO workers publish validated releases.
              </p>
              <p style={{ margin: 0 }}>Role: {role ?? "none"}</p>
            </div>
          )}
        </div>
      </aside>

      <section style={{ position: "relative", minWidth: 0 }}>
        <div
          style={{
            position: "absolute",
            top: 12,
            left: 12,
            zIndex: 3,
            display: "flex",
            gap: 8,
            flexWrap: "wrap",
          }}
        >
          <div
            style={{
              display: "flex",
              background: "var(--growa-cream)",
              borderRadius: 999,
              padding: 0,
              gap: 0,
              overflow: "hidden",
            }}
          >
            {(["doha", "qatar"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setScope(s)}
                style={{
                  border: 0,
                  borderRadius: 999,
                  padding: "8px 14px",
                  fontWeight: 500,
                  textTransform: "uppercase",
                  fontSize: 12,
                  background: scope === s ? "var(--growa-ink)" : "transparent",
                  color: scope === s ? "#fff" : "var(--growa-ink)",
                  cursor: "pointer",
                }}
              >
                {s}
              </button>
            ))}
          </div>
          <Badge tone={!active ? "neutral" : active.status === "validated" ? "ok" : "warn"}>
            {active?.status ?? "off"}
          </Badge>
        </div>
        <CityViewMap
          modeId={modeId ?? "city"}
          scope={scope}
          apiKey={esriToken}
          opacity={opacity}
          groundEdges={groundEdges}
          buildingEdges={buildingEdges}
          edgeWidth={edgeWidth}
          year={year}
          season={season}
        />
      </section>

      <aside style={{ borderLeft: "1px solid var(--border)", background: "#fff", overflow: "auto" }}>
        <div style={{ padding: 16, borderBottom: "1px solid var(--border)" }}>
          <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 1, color: "var(--muted)" }}>
            DETAILS
          </div>
          <h1 style={{ margin: "6px 0 0", fontSize: 18 }}>
            {active?.name ?? "No thematic layer"}
          </h1>
          <p style={{ margin: "8px 0 0", color: "var(--muted)", fontSize: 13 }}>
            {active?.description ??
              "Satellite ground + 3D city with black building edges. Road/park outlines stay on top when layers are on. Click a layer to activate; click again to turn it off."}
          </p>
        </div>
        <div style={{ borderBottom: "1px solid var(--border)" }}>
          <Legend
            title={active ? `Legend · ${active.name}` : "Legend"}
            items={legendItems}
          />
        </div>
        <div style={{ padding: 16, borderBottom: "1px solid var(--border)" }}>
          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8 }}>Active context</div>
          <dl style={{ margin: 0, display: "grid", gap: 8, fontSize: 13 }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <dt style={{ color: "var(--muted)" }}>Mode id</dt>
              <dd style={{ margin: 0 }}>
                <code>{modeId ?? "off"}</code>
              </dd>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <dt style={{ color: "var(--muted)" }}>Scope</dt>
              <dd style={{ margin: 0 }}>{scope.toUpperCase()}</dd>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <dt style={{ color: "var(--muted)" }}>View</dt>
              <dd style={{ margin: 0 }}>{scope === "doha" ? "3D West Bay" : "National top"}</dd>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <dt style={{ color: "var(--muted)" }}>Basemap</dt>
              <dd style={{ margin: 0 }}>Satellite</dd>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <dt style={{ color: "var(--muted)" }}>Time</dt>
              <dd style={{ margin: 0 }}>
                {season} {year}
              </dd>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <dt style={{ color: "var(--muted)" }}>Opacity</dt>
              <dd style={{ margin: 0 }}>{opacity}%</dd>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <dt style={{ color: "var(--muted)" }}>Tag</dt>
              <dd style={{ margin: 0 }}>{active?.tag ?? "—"}</dd>
            </div>
          </dl>
        </div>
        <div style={{ padding: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8 }}>Scientific boundary</div>
          <p style={{ margin: 0, fontSize: 13, color: "var(--muted)", lineHeight: 1.5 }}>
            Official CGIS layers use Qatar GIS. PC layers use the same guided SFIM+HPA
            super-resolution as Growa field maps (see backend_beta SATELLITE_MAP_PROCESSING),
            with NDVI / NDMI / LULC / Landsat on top and a minimum of 2D satellite showing
            through. Hotspot / UTFVI remain LST previews until validated.
          </p>
        </div>
      </aside>
    </div>
  );
}
