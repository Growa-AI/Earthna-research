"use client";

import { useEffect, useRef, useState } from "react";
import {
  GOVCAT,
  MODE_GOV_KEYS,
  hexToRgba,
  officialUrl,
} from "@/lib/cgis/catalog";
import {
  PARK_VEG_MODE,
  buildParkVegetationGraphics,
  parkBoundaryRenderer,
} from "@/lib/cgis/parkVegetation";
import {
  buildTreeGraphicsLayer,
  extentToWgs84,
  fetchPlantPointsForExtent,
} from "@/lib/cgis/individualPlants";
import {
  buildNnVegetationLayer,
  fetchNnVegetationForExtent,
} from "@/lib/plants/nnVegetationLayer";
import { CAMERAS, ESRI } from "@/lib/esri/config";
import { absoluteStyle, stylizeTopo } from "@/lib/esri/groundEdges";
import {
  PC_OVERLAY,
  planetaryIntelligenceLayer,
  toSrProxyTileTemplate,
} from "@/lib/planetary/computer";

type Props = {
  modeId: string;
  scope: "doha" | "qatar";
  apiKey?: string | null;
  opacity?: number;
  groundEdges?: boolean;
  buildingEdges?: boolean;
  edgeWidth?: number;
  year?: number;
  season?: string;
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
  /** Harmonized PC visual under thematic intelligence. */
  overlayUnderlay: ArcAny | null;
  /** Vegetation patches clipped to park boundaries (gov_park_veg). */
  parkVegLayer: ArcAny | null;
  parkVegWatch: ArcAny | null;
  /** Individual plant canopy polygons (gov_vegetation). */
  treeLayer: ArcAny | null;
  treeWatch: ArcAny | null;
  /** Nationwide NN vegetation polygons (nn_vegetation). */
  nnLayer: ArcAny | null;
  nnWatch: ArcAny | null;
  edgeLayer: ArcAny | null;
  edgeStyle: ArcAny | null;
  edgeInfo: ArcAny | null;
  /** Saved basemap layer visibility while intelligence rasters hide satellite. */
  basemapVis: Map<ArcAny, boolean>;
  satelliteHidden: boolean;
  modeRev: number;
  destroyed: boolean;
};

function clearParkVegLayer(eng: Engine) {
  if (eng.parkVegLayer) {
    try {
      eng.parkVegLayer.visible = false;
      eng.map.remove(eng.parkVegLayer);
      eng.parkVegLayer.destroy?.();
    } catch {
      /* ignore */
    }
    eng.parkVegLayer = null;
  }
}

function clearParkVegetation(eng: Engine) {
  if (eng.parkVegWatch) {
    try {
      eng.parkVegWatch.remove?.();
    } catch {
      /* ignore */
    }
    eng.parkVegWatch = null;
  }
  clearParkVegLayer(eng);
}

function clearTreeLayer(eng: Engine) {
  if (eng.treeLayer) {
    try {
      eng.treeLayer.visible = false;
      eng.map.remove(eng.treeLayer);
      eng.treeLayer.destroy?.();
    } catch {
      /* ignore */
    }
    eng.treeLayer = null;
  }
}

function clearIndividualTrees(eng: Engine) {
  if (eng.treeWatch) {
    try {
      eng.treeWatch.remove?.();
    } catch {
      /* ignore */
    }
    eng.treeWatch = null;
  }
  clearTreeLayer(eng);
}

function clearNnLayer(eng: Engine) {
  if (eng.nnLayer) {
    try {
      eng.nnLayer.visible = false;
      eng.map.remove(eng.nnLayer);
      eng.nnLayer.destroy?.();
    } catch {
      /* ignore */
    }
    eng.nnLayer = null;
  }
}

function clearNnVegetation(eng: Engine) {
  if (eng.nnWatch) {
    try {
      eng.nnWatch.remove?.();
    } catch {
      /* ignore */
    }
    eng.nnWatch = null;
  }
  clearNnLayer(eng);
}

async function refreshNnVegetation(eng: Engine, rev: number) {
  if (!eng.view?.extent) return { count: 0, error: "no extent" };
  const ext = eng.view.extent;
  let xmin = ext.xmin;
  let ymin = ext.ymin;
  let xmax = ext.xmax;
  let ymax = ext.ymax;
  try {
    const geo = eng.arc.webMercatorUtils?.webMercatorToGeographic?.(ext);
    if (geo && Number.isFinite(geo.xmin)) {
      xmin = geo.xmin;
      ymin = geo.ymin;
      xmax = geo.xmax;
      ymax = geo.ymax;
    }
  } catch {
    /* fall through */
  }
  const wgs = extentToWgs84({ xmin, ymin, xmax, ymax });
  if (!wgs) return { count: 0, error: "bad extent" };

  const result = await fetchNnVegetationForExtent(wgs);
  if (eng.destroyed || rev !== eng.modeRev) return result;

  clearNnLayer(eng);
  if (result.features.length) {
    const layer = buildNnVegetationLayer({
      arc: eng.arc,
      features: result.features,
    });
    eng.map.add(layer);
    eng.nnLayer = layer;
  }
  return result;
}

async function refreshIndividualTrees(eng: Engine, rev: number) {
  if (!eng.view?.extent) return { plants: [], osm: 0, imagery: 0, error: "no extent" };
  const ext = eng.view.extent;
  let xmin = ext.xmin;
  let ymin = ext.ymin;
  let xmax = ext.xmax;
  let ymax = ext.ymax;
  try {
    const geo = eng.arc.webMercatorUtils?.webMercatorToGeographic?.(ext);
    if (geo && Number.isFinite(geo.xmin)) {
      xmin = geo.xmin;
      ymin = geo.ymin;
      xmax = geo.xmax;
      ymax = geo.ymax;
    }
  } catch {
    /* fall through to numeric mercator decode */
  }
  const wgs = extentToWgs84({ xmin, ymin, xmax, ymax });
  if (!wgs) return { plants: [], osm: 0, imagery: 0, error: "bad extent" };

  const result = await fetchPlantPointsForExtent({
    xmin: wgs.west,
    ymin: wgs.south,
    xmax: wgs.east,
    ymax: wgs.north,
  });
  if (eng.destroyed || rev !== eng.modeRev) return result;

  clearTreeLayer(eng);
  if (result.plants.length) {
    const layer = buildTreeGraphicsLayer({
      arc: eng.arc,
      plants: result.plants,
    });
    eng.map.add(layer);
    eng.treeLayer = layer;
  }
  return result;
}

function forEachBasemapLayer(map: ArcAny, fn: (layer: ArcAny) => void) {
  const bm = map?.basemap;
  if (!bm) return;
  for (const coll of [bm.baseLayers, bm.referenceLayers]) {
    coll?.forEach?.((l: ArcAny) => fn(l));
  }
}

/** Restore / keep satellite 2D ground (PC overlays stay partially transparent over it). */
function showSatelliteBasemap(eng: Engine, groundEdges: boolean) {
  forEachBasemapLayer(eng.map, (layer) => {
    if (layer === eng.edgeLayer) {
      layer.visible = !!groundEdges;
      return;
    }
    const prev = eng.basemapVis.get(layer);
    layer.visible = prev === undefined ? true : prev;
  });
  if (eng.edgeLayer) eng.edgeLayer.visible = !!groundEdges;
  eng.satelliteHidden = false;
  raiseGroundEdges(eng, groundEdges);
}

/**
 * Keep black road / park / water linework on top of CGIS + PC overlays
 * so boundaries stay marked while thematic layers are on.
 */
function raiseGroundEdges(eng: Engine, groundEdges: boolean) {
  const layer = eng.edgeLayer;
  const map = eng.map;
  if (!layer || !map) return;
  layer.visible = !!groundEdges;
  if (!groundEdges) return;
  try {
    // Prefer operational stack (above basemap + WebTile/Feature overlays).
    const inBasemap = map.basemap?.baseLayers?.indexOf?.(layer) ?? -1;
    if (inBasemap >= 0) map.basemap.baseLayers.remove(layer);
    const idx = map.layers?.indexOf?.(layer) ?? -1;
    if (idx < 0) map.add(layer);
    const n = map.layers?.length ?? 0;
    if (n > 0) map.reorder?.(layer, n - 1);
  } catch {
    try {
      map.add(layer);
    } catch {
      /* already present */
    }
  }
}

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
          "config",
          "Camera",
          "FeatureLayer",
          "WebTileLayer",
          "VectorTileLayer",
          "reactiveUtils",
          "GraphicsLayer",
          "Graphic",
          "geometryEngine",
          "webMercatorUtils",
          "Polygon",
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

function edgeSpec(size: number) {
  return { type: "solid", color: [0, 0, 0, 1], size };
}

/** Simple mesh that keeps original shading (multiply white) + black solid edges. */
function edgedMeshRenderer(edge: ArcAny) {
  return {
    type: "simple",
    symbol: {
      type: "mesh-3d",
      symbolLayers: [
        {
          type: "fill",
          material: { color: "#ffffff", colorMixMode: "multiply" },
          edges: { ...edge, color: [...edge.color] },
        },
      ],
    },
  };
}

function setRendererEdges(renderer: ArcAny, edge: ArcAny) {
  let count = 0;
  const visited = new Set<ArcAny>();
  function changeSymbol(symbol: ArcAny) {
    if (!symbol || visited.has(symbol)) return;
    visited.add(symbol);
    const type = symbol.type;
    if (type !== "mesh-3d" && type !== "polygon-3d" && type !== "mesh-3d-symbol") return;
    const layers = symbol.symbolLayers?.toArray?.() ?? symbol.symbolLayers ?? [];
    for (const layer of layers) {
      if (
        (type.includes("mesh") && (layer.type === "fill" || !layer.type)) ||
        layer.type === "extrude" ||
        layer.type === "fill"
      ) {
        layer.edges = { ...edge, color: [...edge.color] };
        count++;
      }
    }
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
  const scene = out.filter((l) => {
    const t = String(l.type || "");
    const lt = String(l.layerType || l.geometryType || "");
    if (/tree|vegetation|water|point cloud|integrated.?mesh/i.test(l.title || "")) {
      return false;
    }
    return (
      t === "scene" ||
      t === "scene-layer" ||
      lt === "3d-object" ||
      /building|city|urban|3d object/i.test(l.title || "")
    );
  });
  const named = scene.filter((l) =>
    /building|city|urban|3d object/i.test(l.title || ""),
  );
  return named.length ? named : scene.filter((l) => l.layerType === "3d-object" || /building/i.test(l.title || ""));
}

/** Always paint black 3D building edges — including when no thematic layer is active. */
function applyBuildingEdges(eng: Engine, enabled: boolean, widthPx: number) {
  // Refresh discovery: scene layers often finish loading after first paint.
  const found = collectBuildings(eng.map);
  for (const layer of found) {
    if (!eng.originals.has(layer)) {
      eng.originals.set(layer, {
        renderer: layer.renderer?.clone?.() ?? layer.renderer,
        visible: layer.visible !== false,
      });
    }
  }
  if (found.length) eng.buildings = found;

  const width = Math.max(1, Math.min(3, widthPx));
  const edge = edgeSpec(width);

  for (const layer of eng.buildings) {
    const original = eng.originals.get(layer);
    if (!original) continue;
    try {
      // Keep original city buildings visible even with no thematic layer.
      if (layer.visible === false && enabled) layer.visible = true;

      if (!enabled) {
        if (original.renderer) layer.renderer = original.renderer;
        continue;
      }

      let next =
        original.renderer?.clone?.() ??
        (original.renderer ? structuredClone(original.renderer) : null);

      if (!next) {
        next = edgedMeshRenderer(edge);
      } else if (!setRendererEdges(next, edge)) {
        // Renderer had no mutable mesh fill — force edged mesh while preserving shading.
        next = edgedMeshRenderer(edge);
      }
      layer.renderer = next;
    } catch (e) {
      try {
        layer.renderer = edgedMeshRenderer(edge);
      } catch (err) {
        console.warn("Building edges", layer.title, e, err);
      }
    }
  }
  return eng.buildings.length;
}

const GREEN_KEYS = new Set([
  "parks",
  "playing",
  "vegetation",
  "mangrove",
  "landscape",
  "landparks",
  "protected",
  "recreation",
  "agriculture",
  "farms",
  "sports",
  "zoningGreen",
]);

function govSymbol(
  color: string,
  opts?: { outlineOnly?: boolean; blackRing?: boolean; emphasize?: boolean },
) {
  const blackRing = !!opts?.blackRing;
  const outlineOnly = !!opts?.outlineOnly;
  const emphasize = !!opts?.emphasize;
  return {
    type: "simple-fill",
    // Vegetation uses outline-only so area blobs do not swallow individual plants.
    color: outlineOnly
      ? [0, 0, 0, 0]
      : hexToRgba(color, emphasize ? 0.92 : blackRing ? 0.55 : 0.72),
    outline: {
      color: outlineOnly
        ? hexToRgba(color, 1)
        : emphasize
          ? [8, 28, 12, 1]
          : blackRing
            ? [17, 17, 17, 1]
            : [17, 30, 19, 1],
      width: outlineOnly ? 2.2 : emphasize ? 1.6 : blackRing ? 1.8 : 0.9,
    },
  };
}

function govRenderer(key: string) {
  const c = GOVCAT[key];
  const blackRing = GREEN_KEYS.has(key);
  // Vegetation polygons are area blobs — draw as outlines so individual
  // plant markers stay the primary entity signal (see user screenshot).
  const vegetationOutline = key === "vegetation";
  const emphasize = false;
  if (c.classes && c.classField) {
    return {
      type: "unique-value",
      field: c.classField,
      defaultSymbol: govSymbol(c.color, {
        blackRing,
        emphasize,
        outlineOnly: vegetationOutline || !!c.outline,
      }),
      uniqueValueInfos: c.classes.map(([value, label, color]) => ({
        value,
        label,
        symbol: govSymbol(color, {
          blackRing: vegetationOutline ? true : blackRing,
          emphasize,
          outlineOnly: vegetationOutline || !!c.outline,
        }),
      })),
    };
  }
  return {
    type: "simple",
    symbol: govSymbol(c.color, {
      outlineOnly: vegetationOutline || !!c.outline,
      blackRing,
      emphasize,
    }),
  };
}

export function CityViewMap({
  modeId,
  scope,
  apiKey,
  opacity = 78,
  groundEdges = true,
  buildingEdges = true,
  edgeWidth = 2.4,
  year = 2024,
  season = "summer",
}: Props) {
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);
  const [status, setStatus] = useState("Connecting to ArcGIS…");
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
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
          "esri/config",
          "esri/Camera",
          "esri/layers/FeatureLayer",
          "esri/layers/WebTileLayer",
          "esri/layers/VectorTileLayer",
          "esri/core/reactiveUtils",
          "esri/layers/GraphicsLayer",
          "esri/Graphic",
          "esri/geometry/geometryEngine",
          "esri/geometry/support/webMercatorUtils",
          "esri/geometry/Polygon",
        ]);
        if (cancelled) return;
        if (apiKey) arc.config.apiKey = apiKey;

        const map = new arc.WebScene({
          portalItem: { id: ESRI.defaultWebSceneId },
        });
        await map.load();
        if (cancelled) return;

        // 2D ground under the 3D city: Esri World Imagery (satellite).
        map.basemap = ESRI.satelliteBasemap;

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
          overlayUnderlay: null,
          parkVegLayer: null,
          parkVegWatch: null,
          treeLayer: null,
          treeWatch: null,
          nnLayer: null,
          nnWatch: null,
          edgeLayer: null,
          edgeStyle: null,
          edgeInfo: null,
          basemapVis: new Map(),
          satelliteHidden: false,
          modeRev: 0,
          destroyed: false,
        };

        setStatus(
          `Doha 3D · West Bay · Planetary Computer S2 · ${buildings.length} building layer(s)`,
        );
        setError(null);
        setReady(true);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Map failed to start");
          setStatus("Map unavailable");
          setReady(false);
        }
      }
    }

    boot();
    return () => {
      cancelled = true;
      setReady(false);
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

  // Keep SceneView filled when side panels open/close (fullscreen map).
  useEffect(() => {
    const el = host.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const eng = engine.current;
      if (!eng || eng.destroyed || !eng.view) return;
      try {
        eng.view.resize();
      } catch {
        /* ignore */
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ready]);

  // Scope → fly camera without remounting (skip first paint — boot already set West Bay).
  const scopeReady = useRef(false);
  useEffect(() => {
    if (!ready) return;
    const eng = engine.current;
    if (!eng || eng.destroyed || !eng.view) return;
    if (!scopeReady.current) {
      scopeReady.current = true;
      return;
    }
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
  }, [scope, ready]);

  // Building edges (3D black outlines) — always, including city / no thematic layer.
  useEffect(() => {
    if (!ready) return;
    const eng = engine.current;
    if (!eng || eng.destroyed) return;

    const paint = () => applyBuildingEdges(eng, buildingEdges, edgeWidth);
    paint();

    // Scene layers often arrive after WebScene.when(); retry briefly.
    const t1 = setTimeout(paint, 800);
    const t2 = setTimeout(paint, 2500);
    const t3 = setTimeout(paint, 5000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [buildingEdges, edgeWidth, ready, modeId]);

  // Ground edges over satellite (2D black road / park / water linework).
  useEffect(() => {
    if (!ready) return;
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
            // Line edges only — sits above thematic overlays so parks/roads stay marked.
            opacity: 1,
            listMode: "hide",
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
          // Operational layer (not basemap) so we can keep it above CGIS / PC tiles.
          map.add(layer);
        }
        const result = stylizeTopo(eng!.edgeStyle, edgeWidth, "all", {
          overSatellite: true,
        });
        if (!result.counts.roads) throw new Error("No road styles found");
        await eng!.edgeLayer.loadStyle(result.style);
        if (cancelled || eng!.destroyed) return;
        raiseGroundEdges(eng!, groundEdges);
        try {
          await view.whenLayerView(eng!.edgeLayer);
        } catch {
          /* optional */
        }
      } catch (e) {
        console.warn("Ground edges:", e);
      }
    }

    syncEdges();
    return () => {
      cancelled = true;
    };
  }, [groundEdges, edgeWidth, ready]);

  // Live mode switching — toggle CGIS / imagery without remounting.
  useEffect(() => {
    if (!ready) return;
    const eng = engine.current;
    if (!eng || eng.destroyed) return;
    let cancelled = false;
    const rev = ++eng.modeRev;

    async function applyMode() {
      const e = engine.current;
      if (!e || e.destroyed || cancelled || rev !== e.modeRev) return;
      const { map, arc, govLayers, view } = e;
      const op = Math.max(0.2, Math.min(1, opacity / 100));

      // Hide previous PC underlay + thematic overlay.
      for (const key of ["overlay", "overlayUnderlay"] as const) {
        const layer = e[key];
        if (!layer) continue;
        try {
          layer.visible = false;
          map.remove(layer);
          layer.destroy?.();
        } catch {
          /* ignore */
        }
        e[key] = null;
      }
      clearParkVegetation(e);
      clearIndividualTrees(e);
      clearNnVegetation(e);
      for (const [, layer] of govLayers) layer.visible = false;

      if (modeId === "city" || !modeId) {
        // No thematic layer: restore satellite + edges.
        showSatelliteBasemap(e, groundEdges);
        applyBuildingEdges(e, buildingEdges, edgeWidth);
        raiseGroundEdges(e, groundEdges);
        setStatus("Original 3D city · satellite ground · black building edges");
        return;
      }

      // Park interiors: NDVI (living green) + CGIS plant patches that intersect parks.
      if (modeId === PARK_VEG_MODE) {
        showSatelliteBasemap(e, groundEdges);
        setStatus("Loading vegetation inside parks…");
        try {
          const live = await planetaryIntelligenceLayer("ndvi", year, season, scope);
          if (cancelled || rev !== e.modeRev) return;
          if (live) {
            const origin =
              typeof window !== "undefined" ? window.location.origin : "";
            const ndvi = new arc.WebTileLayer({
              urlTemplate: toSrProxyTileTemplate(live.tileTemplate, origin, "thematic"),
              title: "NDVI · living vegetation underlay",
              copyright: live.copyright,
              opacity: Math.min(op, 0.42),
              listMode: "hide",
            });
            map.add(ndvi);
            e.overlay = ndvi;
          }

          let parks = govLayers.get("parks");
          const parkCat = GOVCAT.parks;
          if (!parks) {
            parks = new arc.FeatureLayer({
              url: officialUrl("parks"),
              title: `CGIS | ${parkCat.title}`,
              visible: false,
              definitionExpression: parkCat.where || "1=1",
              labelsVisible: false,
              elevationInfo: { mode: "on-the-ground" },
              popupEnabled: true,
              opacity: Math.min(op, 0.9),
              listMode: "hide",
              renderer: parkBoundaryRenderer(),
            });
            await parks.load();
            if (cancelled || rev !== e.modeRev) {
              parks.destroy();
              return;
            }
            map.add(parks);
            govLayers.set("parks", parks);
          } else {
            parks.definitionExpression = parkCat.where || "1=1";
            parks.renderer = parkBoundaryRenderer();
            parks.opacity = Math.min(op, 0.9);
          }
          parks.visible = true;

          const refreshParkVeg = async () => {
            const eng = engine.current;
            if (!eng || eng.destroyed || cancelled || rev !== eng.modeRev) return;
            const parksLayer = eng.govLayers.get("parks");
            if (!parksLayer) return;
            try {
              const built = await buildParkVegetationGraphics({
                arc: eng.arc,
                view: eng.view,
                parksLayer,
                geometryEngine: eng.arc.geometryEngine,
                opacity: Math.min(op, 0.92),
              });
              if (cancelled || rev !== eng.modeRev) {
                built.layer.destroy?.();
                return;
              }
              clearParkVegLayer(eng);
              eng.map.add(built.layer);
              eng.parkVegLayer = built.layer;
              raiseGroundEdges(eng, groundEdges);
              setStatus(
                `Parks · ${built.stats.parks} boundaries · ${built.stats.patches} plant patches` +
                  (built.stats.sources.vegetation
                    ? ` · ${built.stats.sources.vegetation} veg`
                    : "") +
                  " · NDVI underlay",
              );
            } catch (err) {
              console.warn("park vegetation refresh", err);
              setStatus("Park vegetation query limited · showing park boundaries + NDVI");
            }
          };

          await refreshParkVeg();
          if (cancelled || rev !== e.modeRev) return;
          applyBuildingEdges(e, buildingEdges, edgeWidth);
          raiseGroundEdges(e, groundEdges);

          // Rebuild clipped plant patches when the camera settles.
          e.parkVegWatch = arc.reactiveUtils.when(
            () => view.stationary,
            (stationary: boolean) => {
              if (stationary) void refreshParkVeg();
            },
          );
        } catch (err) {
          showSatelliteBasemap(e, groundEdges);
          raiseGroundEdges(e, groundEdges);
          setStatus(
            `Park vegetation unavailable · ${err instanceof Error ? err.message : "error"}`,
          );
        }
        return;
      }

      // Nationwide NN scan polygons (imported qatar_vegetation.geojson → PostGIS).
      if (modeId === "nn_vegetation") {
        showSatelliteBasemap(e, groundEdges);
        setStatus("Loading NN vegetation polygons…");
        try {
          const first = await refreshNnVegetation(e, rev);
          if (cancelled || rev !== e.modeRev) return;
          applyBuildingEdges(e, buildingEdges, edgeWidth);
          raiseGroundEdges(e, groundEdges);
          const n = first?.count ?? 0;
          setStatus(
            n
              ? `${n} NN polygons in view · full Qatar scan (zoom for density)`
              : `No NN polygons in view · ${first?.error ?? "zoom to vegetated area"}`,
          );
          e.nnWatch = arc.reactiveUtils.when(
            () => view.stationary,
            async (stationary: boolean) => {
              if (!stationary) return;
              const eng = engine.current;
              if (!eng || eng.destroyed || rev !== eng.modeRev) return;
              const next = await refreshNnVegetation(eng, rev);
              if (eng.destroyed || rev !== eng.modeRev) return;
              raiseGroundEdges(eng, groundEdges);
              const c = next?.count ?? 0;
              setStatus(
                c
                  ? `${c} NN polygons in view · full Qatar scan (zoom for density)`
                  : `No NN polygons in view · ${next?.error ?? "zoom closer"}`,
              );
            },
          );
        } catch (err) {
          showSatelliteBasemap(e, groundEdges);
          raiseGroundEdges(e, groundEdges);
          setStatus(
            `NN vegetation unavailable · ${err instanceof Error ? err.message : "error"}`,
          );
        }
        return;
      }

      // Trace a canopy polygon on each plant — do not draw CGIS area blobs.
      if (modeId === "gov_vegetation") {
        showSatelliteBasemap(e, groundEdges);
        setStatus("Tracing plant canopy polygons…");
        try {
          const live = await planetaryIntelligenceLayer("green", year, season, scope);
          if (cancelled || rev !== e.modeRev) return;
          const origin =
            typeof window !== "undefined" ? window.location.origin : "";
          if (live?.underlay) {
            const under = new arc.WebTileLayer({
              urlTemplate: toSrProxyTileTemplate(live.underlay.tileTemplate, origin),
              title: live.underlay.title,
              copyright: live.underlay.copyright,
              opacity: Math.min(op, live.underlay.opacity ?? PC_OVERLAY.underlayOpacity),
              listMode: "hide",
            });
            map.add(under);
            e.overlayUnderlay = under;
          }
          if (live) {
            const green = new arc.WebTileLayer({
              urlTemplate: toSrProxyTileTemplate(live.tileTemplate, origin, "thematic"),
              title: "PC · green screening (gaps between plants)",
              copyright: live.copyright,
              opacity: Math.min(op, 0.22),
              listMode: "hide",
            });
            map.add(green);
            e.overlay = green;
          }

          // CGIS area outlines as fallback only — plant canopy polygons are primary.
          const vegKey = "vegetation";
          let veg = govLayers.get(vegKey);
          const cat = GOVCAT[vegKey];
          if (!veg) {
            veg = new arc.FeatureLayer({
              url: officialUrl(vegKey),
              title: `CGIS | ${cat.title} (outline fallback)`,
              visible: false,
              definitionExpression: cat.where || "1=1",
              labelsVisible: false,
              elevationInfo: { mode: "on-the-ground" },
              popupEnabled: false,
              opacity: 0.55,
              listMode: "hide",
              renderer: govRenderer(vegKey),
            });
            await veg.load();
            if (cancelled || rev !== e.modeRev) {
              veg.destroy();
              return;
            }
            map.add(veg);
            govLayers.set(vegKey, veg);
          } else {
            veg.definitionExpression = cat.where || "1=1";
            veg.renderer = govRenderer(vegKey);
            veg.opacity = 0.55;
          }

          const treeResult = await refreshIndividualTrees(e, rev);
          if (cancelled || rev !== e.modeRev) return;
          const plantCount = treeResult?.plants?.length ?? 0;
          // Show CGIS outlines only when plant detection returned nothing.
          veg.visible = plantCount === 0;
          applyBuildingEdges(e, buildingEdges, edgeWidth);
          raiseGroundEdges(e, groundEdges);
          setStatus(
            plantCount
              ? `${plantCount} plant canopy polygons · ${treeResult?.osm ?? 0} OSM + ${treeResult?.imagery ?? 0} imagery`
              : `No plant canopies · CGIS outlines · ${treeResult?.error ?? "zoom closer"}`,
          );

          e.treeWatch = arc.reactiveUtils.when(
            () => view.stationary,
            async (stationary: boolean) => {
              if (!stationary) return;
              const eng = engine.current;
              if (!eng || eng.destroyed || rev !== eng.modeRev) return;
              const next = await refreshIndividualTrees(eng, rev);
              if (eng.destroyed || rev !== eng.modeRev) return;
              raiseGroundEdges(eng, groundEdges);
              const n = next?.plants?.length ?? 0;
              const vegLayer = eng.govLayers.get("vegetation");
              if (vegLayer) vegLayer.visible = n === 0;
              setStatus(
                n
                  ? `${n} plant canopy polygons · ${next?.osm ?? 0} OSM + ${next?.imagery ?? 0} imagery`
                  : `No plant canopies · CGIS outlines · ${next?.error ?? "zoom closer"}`,
              );
            },
          );
        } catch (err) {
          showSatelliteBasemap(e, groundEdges);
          raiseGroundEdges(e, groundEdges);
          setStatus(
            `Vegetation mode unavailable · ${err instanceof Error ? err.message : "error"}`,
          );
        }
        return;
      }

      const govKeys = MODE_GOV_KEYS[modeId];
      if (govKeys?.length) {
        // CGIS polygons drape over Planetary Computer imagery — keep it visible.
        showSatelliteBasemap(e, groundEdges);
        setStatus(`Loading CGIS · ${modeId}…`);
        const wanted = new Set(govKeys);
        // Hide every cached CGIS layer first (including keys not in this mode).
        for (const [key, layer] of govLayers) {
          layer.visible = wanted.has(key) ? layer.visible : false;
        }
        await Promise.allSettled(
          govKeys.map(async (key) => {
            let layer = govLayers.get(key);
            const cat = GOVCAT[key];
            const where = cat.where || "1=1";
            if (!layer) {
              layer = new arc.FeatureLayer({
                url: officialUrl(key),
                title: `CGIS | ${cat.title}`,
                visible: false,
                definitionExpression: where,
                minScale: cat.minScale || 0,
                maxScale: 0,
                labelsVisible: false,
                elevationInfo: { mode: "on-the-ground" },
                popupEnabled: true,
                opacity: op,
                listMode: "hide",
              });
              if (!cat.nativeRenderer) layer.renderer = govRenderer(key);
              await layer.load();
              if (cancelled || rev !== e.modeRev) {
                layer.destroy();
                return;
              }
              map.add(layer);
              govLayers.set(key, layer);
            } else {
              layer.opacity = op;
              layer.definitionExpression = where;
              if (!cat.nativeRenderer) layer.renderer = govRenderer(key);
              else if (layer.renderer && cat.nativeRenderer) {
                /* keep service renderer */
              }
              try {
                layer.refresh?.();
              } catch {
                /* optional */
              }
            }
            layer.visible = true;
            try {
              await view.whenLayerView(layer);
            } catch {
              /* streams with zoom */
            }
          }),
        );
        if (!cancelled && rev === e.modeRev) {
          applyBuildingEdges(e, buildingEdges, edgeWidth);
          raiseGroundEdges(e, groundEdges);
          setStatus(`CGIS · ${modeId} · ${govKeys.join(" + ")}`);
        }
        return;
      }

      // Intelligence from Microsoft Planetary Computer mosaics (not Esri ImageServer).
      try {
        const live = await planetaryIntelligenceLayer(modeId, year, season, scope);
        if (!live) {
          showSatelliteBasemap(e, groundEdges);
          applyBuildingEdges(e, buildingEdges, edgeWidth);
          raiseGroundEdges(e, groundEdges);
          setStatus(`Mode ${modeId} · awaiting published earthna product`);
          return;
        }
        if (cancelled || rev !== e.modeRev) return;
        setStatus(`Loading ${live.title}…`);
        // Keep Esri 2D satellite visible — PC layers stay partially transparent over it.
        showSatelliteBasemap(e, groundEdges);

        if (live.underlay) {
          const origin =
            typeof window !== "undefined" ? window.location.origin : "";
          const under = new arc.WebTileLayer({
            // Growa guided SFIM+HPA SR proxy (Esri pan + PC Sentinel color).
            urlTemplate: toSrProxyTileTemplate(live.underlay.tileTemplate, origin),
            title: live.underlay.title,
            copyright: live.underlay.copyright,
            opacity: Math.min(
              op,
              live.underlay.opacity ?? PC_OVERLAY.underlayOpacity,
            ),
            listMode: "hide",
            // Reload missing tiles when the view settles (helps after PC blips).
            refreshInterval: 0,
          });
          map.add(under);
          e.overlayUnderlay = under;
        }

        {
          const origin =
            typeof window !== "undefined" ? window.location.origin : "";
          // Thematic indices also go through the proxy so 10 m blocks are dissolved.
          const layer = new arc.WebTileLayer({
            urlTemplate: toSrProxyTileTemplate(
              live.tileTemplate,
              origin,
              "thematic",
            ),
            title: live.title,
            copyright: live.copyright,
            opacity: Math.min(op, live.opacity ?? PC_OVERLAY.thematicOpacity),
            listMode: "hide",
            refreshInterval: 0,
          });
          map.add(layer);
          e.overlay = layer;
        }
        applyBuildingEdges(e, buildingEdges, edgeWidth);
        // Edges last: parks, roads, water stay drawn on top of every overlay.
        raiseGroundEdges(e, groundEdges);
        if (!cancelled && rev === e.modeRev) {
          setStatus(
            live.underlay
              ? `${live.title} · SR + edges on top · 2D sat visible`
              : `${live.title} · edges on top · 2D sat visible`,
          );
        }
      } catch (err) {
        showSatelliteBasemap(e, groundEdges);
        raiseGroundEdges(e, groundEdges);
        if (!cancelled && rev === e.modeRev) {
          setStatus(
            `Planetary Computer unavailable · ${err instanceof Error ? err.message : "error"}`,
          );
        }
      }
    }

    applyMode();
    return () => {
      cancelled = true;
    };
  }, [modeId, opacity, ready, buildingEdges, edgeWidth, year, season, groundEdges, scope]);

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
