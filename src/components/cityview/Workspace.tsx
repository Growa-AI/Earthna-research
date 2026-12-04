"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { Legend } from "@/components/cityview/Legend";
import { SideMenu } from "@/components/cityview/SideMenu";
import { Badge } from "@/components/ui/Badge";
import { legendForMode } from "@/lib/cityview/legends";
import type { LayerCatalogueRow, StudyAreaRow } from "@/lib/earthna/types";

const CityViewMap = dynamic(
  () => import("./CityViewMap").then((m) => m.CityViewMap),
  {
    ssr: false,
    loading: () => (
      <div
        style={{
          height: "100%",
          display: "grid",
          placeItems: "center",
          color: "var(--muted)",
        }}
      >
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
  const [year, setYear] = useState(2024);
  const [season, setSeason] = useState("summer");
  const [opacity, setOpacity] = useState(55);
  const [groundEdges, setGroundEdges] = useState(true);
  const [buildingEdges, setBuildingEdges] = useState(true);
  const [edgeWidth, setEdgeWidth] = useState(2.4);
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

  return (
    <div
      className="cityview-workspace"
      style={{
        display: "grid",
        gridTemplateColumns: "300px minmax(0, 1fr) 300px",
        height: "calc(100vh - 64px)",
        gap: 0,
      }}
    >
      <SideMenu
        layers={layers}
        studyAreas={studyAreas}
        modeId={modeId}
        onToggleMode={toggleMode}
        scope={scope}
        onScope={setScope}
        year={year}
        onYear={setYear}
        season={season}
        onSeason={setSeason}
        opacity={opacity}
        onOpacity={setOpacity}
        edgeWidth={edgeWidth}
        onEdgeWidth={setEdgeWidth}
        groundEdges={groundEdges}
        onGroundEdges={setGroundEdges}
        buildingEdges={buildingEdges}
        onBuildingEdges={setBuildingEdges}
        role={role}
      />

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
            pointerEvents: "none",
          }}
        >
          <Badge tone={!active ? "neutral" : active.status === "validated" ? "ok" : "warn"}>
            {scope.toUpperCase()} · {active?.status ?? "off"}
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

      <aside
        style={{
          borderLeft: "1px solid var(--border-subtle)",
          background: "#fff",
          overflow: "auto",
        }}
      >
        <div style={{ padding: 16, borderBottom: "1px solid var(--border-subtle)" }}>
          <div
            style={{
              fontSize: 10,
              fontWeight: 800,
              letterSpacing: "0.12em",
              color: "var(--muted)",
            }}
          >
            DETAILS
          </div>
          <h1 style={{ margin: "6px 0 0", fontSize: 18 }}>
            {active?.name ?? "No thematic layer"}
          </h1>
          <p style={{ margin: "8px 0 0", color: "var(--muted)", fontSize: 13 }}>
            {active?.description ??
              "Satellite ground + 3D city with black building edges. Road/park outlines stay on top when layers are on. Toggle a layer in the side menu; toggle again to turn it off."}
          </p>
        </div>
        <div style={{ borderBottom: "1px solid var(--border-subtle)" }}>
          <Legend
            title={active ? `Legend · ${active.name}` : "Legend"}
            items={legendItems}
          />
        </div>
        <div style={{ padding: 16, borderBottom: "1px solid var(--border-subtle)" }}>
          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8 }}>Active context</div>
          <dl style={{ margin: 0, display: "grid", gap: 8, fontSize: 13 }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <dt style={{ color: "var(--muted)" }}>Mode</dt>
              <dd style={{ margin: 0 }}>
                <code>{modeId ?? "off"}</code>
              </dd>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <dt style={{ color: "var(--muted)" }}>Area</dt>
              <dd style={{ margin: 0 }}>{scope === "doha" ? "Doha 3D" : "Qatar"}</dd>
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
            Official CGIS layers use Qatar GIS. PC layers use guided SFIM+HPA super-resolution
            (Esri structure + Sentinel color), with NDVI / NDMI / LULC / Landsat over a faintly
            visible 2D satellite base. Hotspot / UTFVI remain LST previews until validated.
          </p>
        </div>
      </aside>
    </div>
  );
}
