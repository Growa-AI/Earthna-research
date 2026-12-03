"use client";

import { useEffect, useRef, useState } from "react";
import {
  GOVCAT,
  LIVE_IMAGERY,
  MODE_GOV_KEYS,
  hexToRgba,
  officialUrl,
} from "@/lib/cgis/catalog";
import { CAMERAS, ESRI } from "@/lib/esri/config";
import { absoluteStyle, stylizeTopo } from "@/lib/esri/groundEdges";

type Props = {
  modeId: string;
  scope: "doha" | "qatar";
  apiKey?: string | null;
  opacity?: number;
  groundEdges?: boolean;
  buildingEdges?: boolean;
  edgeWidth?: number;
};

// ArcGIS AMD modules are untyped at runtime in this CDN integration.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ArcAny = any;

type Engine = {
  view: ArcAny;
  map: ArcAny;
  arc: Record<string, ArcAny>;
  buildings: ArcAny[];
  originals: Map<ArcAny, { renderer: ArcAny; visible: boolean }>;
  govLayers: Map<string, ArcAny>;
  overlay: ArcAny | null;
  edgeLayer: ArcAny | null;
  edgeStyle: ArcAny | null;
  edgeInfo: ArcAny | null;
  modeRev: number;
  destroyed: boolean;
};

declare global {
  interface Window {
    require?: (mods: string[], cb: (...args: ArcAny[]) => void, err?: (e: Error) => void) => void;
  }
}

function loadCss(href: string) {
  if (document.querySelector(`link[href="${href}"]`)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  document.head.appendChild(link);
}

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    if (typeof window.require === "function") {
      resolve();
      return;
    }
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("ArcGIS SDK failed")));
      return;
    }
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Failed to load ArcGIS SDK"));
    document.head.appendChild(s);
  });
}

function requireModules(names: string[]) {
  return new Promise<Record<string, ArcAny>>((resolve, reject) => {
    if (!window.require) {
      reject(new Error("ArcGIS loader unavailable"));
      return;
    }
    window.require!(
      names,
      (...args: ArcAny[]) => {
        const keys = [
          "WebScene",
          "SceneView",
          "Basemap",
          "config",
          "Camera",
          "FeatureLayer",
          "ImageryLayer",
          "VectorTileLayer",
          "reactiveUtils",
        ];
        const out: Record<string, ArcAny> = {};
        keys.forEach((k, i) => {
          out[k] = args[i];
        });
        resolve(out);
      },
      (e: Error) => reject(e),
    );
  });
}

function setRendererEdges(renderer: ArcAny, edge: ArcAny) {
  let count = 0;
  const visited = new Set<ArcAny>();
  function changeSymbol(symbol: ArcAny) {
    if (!symbol || visited.has(symbol)) return;
    visited.add(symbol);
    if (symbol.type !== "mesh-3d" && symbol.type !== "polygon-3d") return;
    symbol.symbolLayers?.forEach((layer: ArcAny) => {
      if (
        (symbol.type === "mesh-3d" && layer.type === "fill") ||
        layer.type === "extrude"
      ) {
        layer.edges = { ...edge, color: [...edge.color] };
        count++;
      }
    });
  }
  changeSymbol(renderer.symbol);
  changeSymbol(renderer.defaultSymbol);
  for (const key of ["uniqueValueInfos", "classBreakInfos"]) {
    renderer[key]?.forEach((info: ArcAny) => changeSymbol(info.symbol));
  }
  renderer.uniqueValueGroups?.forEach((group: ArcAny) =>
    group.classes?.forEach((info: ArcAny) => changeSymbol(info.symbol)),
  );
  return count;
}

function collectBuildings(map: ArcAny) {
  const out: ArcAny[] = [];
  const push = (l: ArcAny) => {
    if (l && !out.includes(l)) out.push(l);
  };
  map.allLayers?.forEach(push);
  map.basemap?.baseLayers?.forEach(push);
  map.basemap?.referenceLayers?.forEach(push);
  const scene = out.filter(
    (l) =>
      l.type === "scene" &&
      l.layerType === "3d-object" &&
      !/tree|vegetation|water/i.test(l.title || ""),
  );
  const named = scene.filter((l) =>
    /building|city|urban|3d object/i.test(l.title || ""),
  );
  return named.length ? named : scene;
}

function govSymbol(color: string, outline = false) {
  return {
    type: "simple-fill",
    color: outline ? [0, 0, 0, 0] : hexToRgba(color, 0.52),
    outline: {
      color: outline ? hexToRgba(color, 1) : [17, 30, 19, 1],
      width: outline ? 1.2 : 0.65,
    },
  };
}

function govRenderer(key: string) {
  const c = GOVCAT[key];
  if (c.classes && c.classField) {
    return {
      type: "unique-value",
      field: c.classField,
      defaultSymbol: govSymbol(c.color),
      uniqueValueInfos: c.classes.map(([value, label, color]) => ({
        value,
        label,
        symbol: govSymbol(color),
      })),
    };
  }
  return { type: "simple", symbol: govSymbol(c.color, !!c.outline) };
}

export function CityViewMap({
  modeId,
  scope,
  apiKey,
  opacity = 78,
  groundEdges = true,
  buildingEdges = true,
  edgeWidth = 1.4,
}: Props) {
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);
  const [status, setStatus] = useState("Connecting to ArcGIS…");
  const [error, setError] = useState<string | null>(null);
  const bootOnce = useRef(false);

  // Boot once — never remount on mode/scope (that was resetting the camera).
  useEffect(() => {
    if (bootOnce.current) return;
    bootOnce.current = true;
    let cancelled = false;

    async function boot() {
      if (!host.current) return;
      try {
        loadCss(ESRI.cssUrl);
        await loadScript(ESRI.sdkUrl);
        if (cancelled) return;
        const arc = await requireModules([
          "esri/WebScene",
          "esri/views/SceneView",
          "esri/Basemap",
          "esri/config",
          "esri/Camera",
          "esri/layers/FeatureLayer",
          "esri/layers/ImageryLayer",
          "esri/layers/VectorTileLayer",
          "esri/core/reactiveUtils",
        ]);
        if (cancelled) return;
        if (apiKey) arc.config.apiKey = apiKey;

        const map = new arc.WebScene({
          portalItem: { id: ESRI.defaultWebSceneId },
        });
        await map.load();
        if (cancelled) return;

        // Satellite / hybrid under the 3D city — more realistic ground plane.
        try {
          map.basemap =
            typeof arc.Basemap?.fromId === "function"
              ? arc.Basemap.fromId(ESRI.satelliteBasemap)
              : ESRI.satelliteBasemap;
        } catch {
          map.basemap = "hybrid";
        }

        const cam = CAMERAS.westbay;
        const view = new arc.SceneView({
          container: host.current,
          map,
          qualityProfile: "high",
          camera: new arc.Camera({
            position: {
              longitude: cam.lon,
              latitude: cam.lat,
              z: cam.z,
            },
            heading: cam.heading,
            tilt: cam.tilt,
          }),
          popupEnabled: false,
          ui: { components: ["attribution", "zoom", "compass", "navigation-toggle"] },
          environment: {
            lighting: {
              date: new Date(Date.UTC(2024, 5, 21, 10, 0, 0)),
              directShadowsEnabled: true,
              waterReflectionEnabled: true,
            },
            atmosphereEnabled: true,
            starsEnabled: false,
          },
        });
        await view.when();
        if (cancelled) {
          view.destroy();
          return;
        }

        // Wait briefly for scene layers, then collect buildings.
        await Promise.allSettled(
          (map.allLayers?.toArray?.() ?? []).map((l: ArcAny) =>
            l.load?.().catch(() => null),
          ),
        );
        const buildings = collectBuildings(map);
        const originals = new Map(
          buildings.map((l) => [
            l,
            {
              renderer: l.renderer?.clone?.() ?? l.renderer,
              visible: l.visible,
            },
          ]),
        );

        engine.current = {
          view,
          map,
          arc,
          buildings,
          originals,
          govLayers: new Map(),
          overlay: null,
          edgeLayer: null,
          edgeStyle: null,
          edgeInfo: null,
          modeRev: 0,
          destroyed: false,
        };

        setStatus(
          `Doha 3D · West Bay · satellite ground · ${buildings.length} building layer(s)`,
        );
        setError(null);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Map failed to start");
          setStatus("Map unavailable");
        }
      }
    }

    boot();
    return () => {
      cancelled = true;
      const eng = engine.current;
      if (eng) {
        eng.destroyed = true;
        try {
          eng.view?.destroy?.();
        } catch {
          /* ignore */
        }
        engine.current = null;
      }
      bootOnce.current = false;
    };
    // apiKey only on first boot — changing key requires full remount via key prop if needed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Scope → fly camera without remounting.
  useEffect(() => {
    const eng = engine.current;
    if (!eng || eng.destroyed || !eng.view) return;
    const cam = scope === "qatar" ? CAMERAS.qatar : CAMERAS.westbay;
    eng.view
      .goTo(
        {
          position: { longitude: cam.lon, latitude: cam.lat, z: cam.z },
          heading: cam.heading,
          tilt: cam.tilt,
        },
        { duration: 900 },
      )
      .catch(() => {});
    setStatus(
      scope === "qatar"
        ? "National overview · Qatar"
        : "Doha 3D · West Bay · satellite ground",
    );
  }, [scope]);

  // Building edges (3D black outlines).
  useEffect(() => {
    const eng = engine.current;
    if (!eng || eng.destroyed) return;
    const width = Math.max(1, Math.min(3, edgeWidth));
    const edge = { type: "solid", color: [0, 0, 0, 1], size: width };

    for (const layer of eng.buildings) {
      if (layer.visible === false) continue;
      const original = eng.originals.get(layer);
      if (!original) continue;
      try {
        if (!buildingEdges) {
          if (original.renderer) layer.renderer = original.renderer;
          continue;
        }
        let next =
          original.renderer?.clone?.() ??
          (original.renderer ? structuredClone(original.renderer) : null);
        if (!next) {
          next = {
            type: "simple",
            symbol: {
              type: "mesh-3d",
              symbolLayers: [
                {
                  type: "fill",
                  material: { color: "#ffffff", colorMixMode: "multiply" },
                  edges: edge,
                },
              ],
            },
          };
        } else if (!setRendererEdges(next, edge)) {
          continue;
        }
        layer.renderer = next;
      } catch (e) {
        console.warn("Building edges", layer.title, e);
      }
    }
  }, [buildingEdges, edgeWidth, status]);

  // Ground edges over satellite (2D black road / park / water linework).
  useEffect(() => {
    const eng = engine.current;
    if (!eng || eng.destroyed) return;
    let cancelled = false;

    async function syncEdges() {
      const { map, arc, view } = eng!;
      if (!groundEdges) {
        if (eng!.edgeLayer) eng!.edgeLayer.visible = false;
        return;
      }
      try {
        if (!eng!.edgeLayer) {
          const layer = new arc.VectorTileLayer({
            portalItem: { id: ESRI.topoItemId },
            title: "Growa | native urban linework",
            visible: false,
            opacity: 0.92,
          });
          await layer.load();
          if (cancelled || eng!.destroyed) {
            layer.destroy();
            return;
          }
          const info = layer.currentStyleInfo;
          if (!info?.style?.layers?.length) throw new Error("Vector style unavailable");
          eng!.edgeStyle = absoluteStyle(info.style, info);
          eng!.edgeInfo = info;
          eng!.edgeLayer = layer;
          map.basemap?.baseLayers?.add(layer);
        }
        const result = stylizeTopo(eng!.edgeStyle, edgeWidth, "all", {
          overSatellite: true,
        });
        if (!result.counts.roads) throw new Error("No road styles found");
        await eng!.edgeLayer.loadStyle(result.style);
        if (cancelled || eng!.destroyed) return;
        eng!.edgeLayer.visible = true;
        try {
          await view.whenLayerView(eng!.edgeLayer);
        } catch {
          /* optional */
        }
        setStatus((s) =>
          s.includes("edges")
            ? s
            : `${s.split(" · edges")[0]} · edges on`,
        );
      } catch (e) {
        console.warn("Ground edges:", e);
      }
    }

    // Retry until engine ready.
    const timer = setInterval(() => {
      if (engine.current?.view) {
        clearInterval(timer);
        syncEdges();
      }
    }, 200);
    const stop = setTimeout(() => clearInterval(timer), 20000);

    return () => {
      cancelled = true;
      clearInterval(timer);
      clearTimeout(stop);
    };
  }, [groundEdges, edgeWidth, status]);

  // Live mode switching — toggle CGIS / imagery without remounting.
  useEffect(() => {
    const eng = engine.current;
    if (!eng || eng.destroyed) return;
    let cancelled = false;
    const rev = ++eng.modeRev;

    async function applyMode() {
      // Wait for engine boot if needed.
      for (let i = 0; i < 100 && !engine.current?.view; i++) {
        await new Promise((r) => setTimeout(r, 100));
      }
      const e = engine.current;
      if (!e || e.destroyed || cancelled || rev !== e.modeRev) return;
      const { map, arc, govLayers, view } = e;
      const op = Math.max(0.2, Math.min(1, opacity / 100));

      // Hide previous thematic overlay.
      if (e.overlay) {
        try {
          e.overlay.visible = false;
          map.remove(e.overlay);
          e.overlay.destroy?.();
        } catch {
          /* ignore */
        }
        e.overlay = null;
      }
      for (const [, layer] of govLayers) layer.visible = false;

      if (modeId === "city" || !modeId) {
        setStatus("Original 3D city · satellite ground · building edges");
        return;
      }

      const govKeys = MODE_GOV_KEYS[modeId];
      if (govKeys?.length) {
        setStatus(`Loading CGIS · ${modeId}…`);
        await Promise.allSettled(
          govKeys.map(async (key) => {
            let layer = govLayers.get(key);
            const cat = GOVCAT[key];
            if (!layer) {
              layer = new arc.FeatureLayer({
                url: officialUrl(key),
                title: `CGIS | ${cat.title}`,
                visible: false,
                definitionExpression: cat.where || "1=1",
                minScale: cat.minScale || 0,
                maxScale: 0,
                labelsVisible: false,
                elevationInfo: { mode: "on-the-ground" },
                popupEnabled: true,
                opacity: op,
              });
              if (!cat.nativeRenderer) layer.renderer = govRenderer(key);
              await layer.load();
              if (cancelled || rev !== e.modeRev) {
                layer.destroy();
                return;
              }
              map.add(layer);
              govLayers.set(key, layer);
              try {
                await view.whenLayerView(layer);
              } catch {
                /* stream with zoom */
              }
            } else {
              layer.opacity = op;
              if (!cat.nativeRenderer) layer.renderer = govRenderer(key);
            }
            layer.visible = true;
          }),
        );
        if (!cancelled && rev === e.modeRev) {
          setStatus(`CGIS live · ${govKeys.join(", ")} · draped on satellite`);
        }
        return;
      }

      const live = LIVE_IMAGERY[modeId];
      if (live) {
        setStatus(`Loading imagery · ${live.title}…`);
        try {
          const layer = new arc.ImageryLayer({
            url: live.url,
            title: live.title,
            opacity: live.opacity ?? op,
            visible: true,
          });
          await layer.load();
          if (cancelled || rev !== e.modeRev) {
            layer.destroy();
            return;
          }
          map.add(layer);
          e.overlay = layer;
          setStatus(`LIVE imagery · ${live.title}`);
        } catch (err) {
          if (!cancelled && rev === e.modeRev) {
            setStatus(
              `Imagery unavailable · ${err instanceof Error ? err.message : "error"}`,
            );
          }
        }
        return;
      }

      setStatus(`Mode ${modeId} · awaiting published earthna product`);
    }

    applyMode();
    return () => {
      cancelled = true;
    };
  }, [modeId, opacity]);

  // Keep lighting shadows on when view exists.
  useEffect(() => {
    const eng = engine.current;
    if (!eng?.view) return;
    try {
      if (eng.view.environment?.lighting) {
        eng.view.environment.lighting.directShadowsEnabled = true;
      }
    } catch {
      /* older runtime */
    }
  }, [status]);

  return (
    <div style={{ position: "relative", width: "100%", height: "100%", background: "#1a1f1c" }}>
      <div ref={host} style={{ position: "absolute", inset: 0 }} />
      <div
        style={{
          position: "absolute",
          left: 12,
          bottom: 12,
          zIndex: 2,
          background: "rgba(255,255,255,0.94)",
          border: "1px solid var(--border-subtle, #e1e4dc)",
          borderRadius: 8,
          padding: "8px 10px",
          fontSize: 12,
          maxWidth: 420,
          color: "var(--growa-ink, #111E13)",
        }}
      >
        {error ? <span style={{ color: "var(--status-critical, #A8392B)" }}>{error}</span> : status}
      </div>
    </div>
  );
}
