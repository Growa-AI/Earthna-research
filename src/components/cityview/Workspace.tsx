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
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);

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

  const cols = [
    leftOpen ? "minmax(260px, 300px)" : "0",
    "minmax(0, 1fr)",
    rightOpen ? "minmax(260px, 300px)" : "0",
  ].join(" ");

  return (
    <div
      className={`cityview-workspace${leftOpen ? "" : " is-left-collapsed"}${
        rightOpen ? "" : " is-right-collapsed"
      }${!leftOpen && !rightOpen ? " is-map-fullscreen" : ""}`}
      style={{
        display: "grid",
        gridTemplateColumns: cols,
        height: "calc(100vh - 64px)",
        gap: 0,
      }}
    >
      <div
        className={`cv-panel cv-panel--left${leftOpen ? " is-open" : " is-closed"}`}
        aria-hidden={!leftOpen}
      >
        {leftOpen ? (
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
            onCollapse={() => setLeftOpen(false)}
          />
        ) : null}
      </div>

      <section className="cv-map-stage">
        {!leftOpen ? (
          <button
            type="button"
            className="cv-panel-rail cv-panel-rail--left"
            onClick={() => setLeftOpen(true)}
            title="Show controls"
            aria-label="Show controls panel"
          >
            Controls
          </button>
        ) : null}
        {!rightOpen ? (
          <button
            type="button"
            className="cv-panel-rail cv-panel-rail--right"
            onClick={() => setRightOpen(true)}
            title="Show details"
            aria-label="Show details panel"
          >
            Details
          </button>
        ) : null}

        <div className="cv-map-chip">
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

      <div
        className={`cv-panel cv-panel--right${rightOpen ? " is-open" : " is-closed"}`}
        aria-hidden={!rightOpen}
      >
        {rightOpen ? (
          <aside className="cv-details" aria-label="Layer details">
            <div className="cv-details__header">
              <div>
                <div className="cv-side__eyebrow">Details</div>
                <h1 className="cv-details__title">
                  {active?.name ?? "No thematic layer"}
                </h1>
              </div>
              <button
                type="button"
                className="cv-panel-toggle"
                onClick={() => setRightOpen(false)}
                title="Hide details"
                aria-label="Hide details panel"
              >
                ›
              </button>
            </div>
            <p className="cv-details__desc">
              {active?.description ??
                "Satellite ground + 3D city with black building edges. Road/park outlines stay on top when layers are on. Toggle a layer in the side menu; toggle again to turn it off."}
            </p>
            <div className="cv-details__block">
              <Legend
                title={active ? `Legend · ${active.name}` : "Legend"}
                items={legendItems}
              />
            </div>
            <div className="cv-details__block">
              <div className="cv-details__label">Active context</div>
              <dl className="cv-details__dl">
                <div>
                  <dt>Mode</dt>
                  <dd>
                    <code>{modeId ?? "off"}</code>
                  </dd>
                </div>
                <div>
                  <dt>Area</dt>
                  <dd>{scope === "doha" ? "Doha 3D" : "Qatar"}</dd>
                </div>
                <div>
                  <dt>Time</dt>
                  <dd>
                    {season} {year}
                  </dd>
                </div>
                <div>
                  <dt>Opacity</dt>
                  <dd>{opacity}%</dd>
                </div>
                <div>
                  <dt>Tag</dt>
                  <dd>{active?.tag ?? "—"}</dd>
                </div>
              </dl>
            </div>
            <div className="cv-details__block">
              <div className="cv-details__label">Scientific boundary</div>
              <p className="cv-details__note">
                Official CGIS layers use Qatar GIS. PC layers use guided SFIM+HPA
                super-resolution (Esri structure + Sentinel color), with NDVI / NDMI /
                LULC / Landsat over a faintly visible 2D satellite base. Hotspot /
                UTFVI remain LST previews until validated.
              </p>
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}
