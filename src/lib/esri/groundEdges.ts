import { ESRI } from "./config";

type StyleLayer = Record<string, unknown> & {
  id?: string;
  type?: string;
  source?: string;
  filter?: unknown;
  paint?: Record<string, unknown>;
  layout?: Record<string, unknown>;
  "source-layer"?: string;
};

type StyleDoc = {
  sprite?: string;
  glyphs?: string;
  layers?: StyleLayer[];
  sources?: Record<string, { url?: string; tiles?: string[] }>;
};

function copyJSON<T>(o: T): T {
  return JSON.parse(JSON.stringify(o)) as T;
}

function extendWidth(w: unknown, extra: number): unknown {
  if (typeof w === "number") return Math.max(0.5, w) + extra;
  if (
    w &&
    typeof w === "object" &&
    !Array.isArray(w) &&
    Array.isArray((w as { stops?: unknown }).stops)
  ) {
    const obj = w as { stops: [number, unknown][] };
    return {
      ...obj,
      stops: obj.stops.map(([z, v]) => [
        z,
        typeof v === "number" ? Math.max(0.5, v) + extra : v,
      ]),
    };
  }
  if (Array.isArray(w)) return ["+", w, extra];
  return 1 + extra;
}

/** Make sprite/glyphs/source URLs absolute for a VectorTileLayer style. */
export function absoluteStyle(
  style: StyleDoc,
  info: { styleUrl?: string; spriteUrl?: string; glyphsUrl?: string; serviceUrl?: string },
): StyleDoc {
  const out = copyJSON(style);
  const base =
    info.styleUrl ||
    `https://www.arcgis.com/sharing/rest/content/items/${ESRI.topoItemId}/resources/styles/root.json`;
  const abs = (x: unknown) => {
    if (typeof x !== "string") return x;
    try {
      return new URL(x, base).href.replace(/%7B/gi, "{").replace(/%7D/gi, "}");
    } catch {
      return x;
    }
  };
  if (out.sprite) out.sprite = (info.spriteUrl || abs(out.sprite)) as string;
  if (out.glyphs) out.glyphs = (info.glyphsUrl || abs(out.glyphs)) as string;
  for (const src of Object.values(out.sources || {})) {
    if (src.url) {
      src.url = (
        info.serviceUrl &&
        /^\.\.?\//.test(src.url) &&
        /^\.\.\/\.\.\/?$/.test(src.url)
          ? info.serviceUrl
          : abs(src.url)
      ) as string;
    }
    if (Array.isArray(src.tiles)) src.tiles = src.tiles.map((t) => abs(t) as string);
  }
  return out;
}

/**
 * V18 black road / park / water edge styling on Esri topo vector tiles.
 * Produces the 2D "trattini" over the basemap.
 */
export function stylizeTopo(
  style: StyleDoc,
  weight = 1.4,
  detail: "all" | "major" = "all",
  opts?: { overSatellite?: boolean },
) {
  const out = copyJSON(style);
  const rows: StyleLayer[] = [];
  const counts = { roads: 0, paths: 0, parks: 0, land: 0, water: 0 };
  const ink = "#111111";
  const roadCore = opts?.overSatellite ? "#f2efe6" : "#e4e2dc";
  const parkFill = "#a4bea0";
  const waterFill = "#344e72";
  const width = Math.max(0.7, Math.min(3, +weight || 1.2));
  const major = detail === "major";
  const key = (l: StyleLayer) =>
    `${l.id || ""} ${l["source-layer"] || ""}`.toLowerCase();
  const roadRE = /road|street|highway|motorway|transportation|bridge|tunnel|interchange|ramp/;
  const pathRE = /path|trail|pedestrian|walkway|footway|cycleway|sidewalk/;
  const parkRE =
    /park|garden|recreat|golf|cemetery|playground|sports? field|forest|woodland|vegetation|grass|green|open.?space|nature|reserve|mangrove/;
  const landRE = /land[ _-]?(use|cover)|landuse|landcover|airport|runway|urban area/;
  const waterRE = /water|river|stream|lake|ocean|marine|coast|shore|canal|reservoir/;
  const minorRE = /local|minor|residential|service|alley|unclassified|small road|tertiary|track/;
  const casingRE = /casing|case(?:\b|\/)|outline|border|edge/;
  const isRoad = (l: StyleLayer) =>
    l.type === "line" &&
    roadRE.test(key(l)) &&
    !pathRE.test(key(l)) &&
    !waterRE.test(key(l));

  const casingKeys = new Set(
    (out.layers || [])
      .filter((l) => isRoad(l) && casingRE.test(String(l.id || "").toLowerCase()))
      .map((l) => JSON.stringify([l.source, l["source-layer"], l.filter || null])),
  );

  for (const l of out.layers || []) {
    const k = key(l);
    l.paint = l.paint || {};
    l.layout = l.layout || {};

    // Over satellite: keep imagery fully readable — black line edges, no opaque fills/labels.
    if (opts?.overSatellite) {
      if (l.type === "background") {
        l.paint["background-opacity"] = 0;
        rows.push(l);
        continue;
      }
      if (l.type === "symbol" || l.type === "raster") {
        l.layout.visibility = "none";
        rows.push(l);
        continue;
      }
      if (l.type === "fill" || l.type === "fill-extrusion") {
        const isPark = parkRE.test(k);
        const isWater = waterRE.test(k);
        if (isPark || isWater) {
          // Transparent fill + black outline so parks/green (and water) get a thin stroke.
          l.layout.visibility = "visible";
          l.paint["fill-opacity"] = 0;
          l.paint["fill-outline-color"] = ink;
          l.paint["fill-antialias"] = true;
          if (isPark) counts.parks++;
          else counts.water++;
          rows.push(l);
          // Thicker polygon stroke (fill-outline is ~1px); line layer on same source-layer.
          const ring = copyJSON(l);
          ring.id = `growa-park-ring/${l.id || counts.parks}`;
          ring.type = "line";
          ring.paint = {
            "line-color": ink,
            "line-opacity": 1,
            "line-width": Math.max(1.1, width * 0.85),
          };
          ring.layout = {
            visibility: "visible",
            "line-join": "round",
            "line-cap": "round",
          };
          delete (ring as { "fill-extrusion-height"?: unknown })[
            "fill-extrusion-height"
          ];
          rows.push(ring);
          continue;
        }
        l.layout.visibility = "none";
        if (landRE.test(k)) counts.land++;
        rows.push(l);
        continue;
      }
    }

    if (l.type === "fill" && /building/.test(k) && !/building landuse/.test(k)) {
      l.layout.visibility = "none";
      rows.push(l);
      continue;
    }

    if (l.type === "fill" && (waterRE.test(k) || parkRE.test(k) || landRE.test(k))) {
      if (waterRE.test(k)) {
        l.paint["fill-color"] = waterFill;
        counts.water++;
      } else if (parkRE.test(k)) {
        l.paint["fill-color"] = parkFill;
        counts.parks++;
      } else {
        counts.land++;
      }
      l.paint["fill-outline-color"] = ink;
      l.paint["fill-antialias"] = true;
      if (parkRE.test(k) || waterRE.test(k)) l.paint["fill-opacity"] = 1;
      rows.push(l);
      continue;
    }

    if (l.type === "line" && pathRE.test(k)) {
      counts.paths++;
      if (major) {
        l.layout.visibility = "none";
        rows.push(l);
        continue;
      }
      l.paint["line-color"] = ink;
      l.paint["line-opacity"] = 1;
      l.paint["line-width"] = extendWidth(l.paint["line-width"], width * 0.18);
      l.layout["line-join"] = "round";
      l.layout["line-cap"] = "round";
      rows.push(l);
      continue;
    }

    if (isRoad(l)) {
      counts.roads++;
      if (major && minorRE.test(k)) {
        l.layout.visibility = "none";
        rows.push(l);
        continue;
      }
      if (casingRE.test(String(l.id || "").toLowerCase())) {
        l.paint["line-color"] = ink;
        l.paint["line-opacity"] = 1;
        l.paint["line-width"] = extendWidth(l.paint["line-width"], width * 0.55);
      } else {
        const sig = JSON.stringify([l.source, l["source-layer"], l.filter || null]);
        if (!casingKeys.has(sig)) {
          const casing = copyJSON(l);
          casing.id = "growa-native-casing/" + l.id;
          casing.paint = casing.paint || {};
          casing.paint["line-color"] = ink;
          casing.paint["line-opacity"] = 1;
          casing.paint["line-width"] = extendWidth(l.paint["line-width"], width * 1.6);
          delete casing.paint["line-pattern"];
          delete casing.paint["line-blur"];
          rows.push(casing);
        }
        l.paint["line-color"] = roadCore;
        l.paint["line-opacity"] = 1;
      }
      rows.push(l);
      continue;
    }

    if (l.type === "line" && (waterRE.test(k) || parkRE.test(k) || landRE.test(k))) {
      l.paint["line-color"] = ink;
      l.paint["line-opacity"] = 1;
      l.paint["line-width"] = extendWidth(l.paint["line-width"], width * 0.25);
      if (waterRE.test(k)) counts.water++;
      else if (parkRE.test(k)) counts.parks++;
      else counts.land++;
    }
    rows.push(l);
  }

  out.layers = rows;
  return { style: out, counts };
}
