from __future__ import annotations

from typing import Any

import numpy as np
from shapely.geometry import Polygon, mapping, shape
from shapely.ops import unary_union

from .config import EXPORT_CLASSES
from .tiles import TileRef, meters_per_pixel


def _pixel_to_lonlat(px: float, py: float, tile: TileRef, size: int = 256) -> tuple[float, float]:
    lon = tile.west + (tile.east - tile.west) * ((px + 0.5) / size)
    lat = tile.north + (tile.south - tile.north) * ((py + 0.5) / size)
    return lon, lat


def mask_to_polygons(
    class_map: np.ndarray,
    conf: np.ndarray,
    tile: TileRef,
    min_area_m2: float = 12.0,
    include_water: bool = False,
) -> list[dict[str, Any]]:
    """
    Vectorize connected components per export class into GeoJSON-like features.
    Uses a simple contour walk via OpenCV when available, else blocky raster cells.
    """
    try:
        import cv2  # type: ignore
    except Exception:
        cv2 = None

    h, w = class_map.shape
    mpp = meters_per_pixel((tile.north + tile.south) / 2, tile.z)
    features: list[dict[str, Any]] = []

    classes = list(EXPORT_CLASSES.keys())
    if include_water:
        classes.append(7)

    for cid in classes:
        label = EXPORT_CLASSES.get(cid, "water" if cid == 7 else f"class_{cid}")
        mask = (class_map == cid).astype(np.uint8) * 255
        if mask.max() == 0:
            continue

        polys: list[Polygon] = []
        if cv2 is not None:
            contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            for cnt in contours:
                if cnt is None or len(cnt) < 3:
                    continue
                ring = []
                for pt in cnt.squeeze(axis=1):
                    lon, lat = _pixel_to_lonlat(float(pt[0]), float(pt[1]), tile, size=w)
                    ring.append((lon, lat))
                if ring[0] != ring[-1]:
                    ring.append(ring[0])
                try:
                    poly = Polygon(ring)
                except Exception:
                    continue
                if not poly.is_valid:
                    poly = poly.buffer(0)
                if poly.is_empty:
                    continue
                polys.append(poly)
        else:
            # Fallback: merge active pixels as tiny squares (coarser).
            ys, xs = np.where(mask > 0)
            # Downsample for speed
            step = 2
            cells = []
            for y, x in zip(ys[::step], xs[::step]):
                lon0, lat0 = _pixel_to_lonlat(x - 0.5, y - 0.5, tile, size=w)
                lon1, lat1 = _pixel_to_lonlat(x + 0.5, y + 0.5, tile, size=w)
                cells.append(
                    Polygon(
                        [
                            (lon0, lat0),
                            (lon1, lat0),
                            (lon1, lat1),
                            (lon0, lat1),
                            (lon0, lat0),
                        ]
                    )
                )
            if cells:
                try:
                    merged = unary_union(cells)
                    if merged.geom_type == "Polygon":
                        polys = [merged]
                    elif merged.geom_type == "MultiPolygon":
                        polys = list(merged.geoms)
                except Exception:
                    polys = cells[:500]

        for poly in polys:
            if poly.is_empty:
                continue
            # Approximate area in m² from geographic bbox scale at tile lat.
            area_deg2 = float(poly.area)
            lat_c = float(poly.centroid.y)
            m_per_deg_lat = 111_320.0
            m_per_deg_lon = 111_320.0 * max(0.2, abs(float(np.cos(np.radians(lat_c)))))
            area_m2 = float(area_deg2 * m_per_deg_lat * m_per_deg_lon)
            if area_m2 < min_area_m2:
                continue

            cx, cy = float(poly.centroid.x), float(poly.centroid.y)
            px = (cx - tile.west) / (tile.east - tile.west) * w
            py = (cy - tile.north) / (tile.south - tile.north) * h
            ix, iy = int(np.clip(px, 0, w - 1)), int(np.clip(py, 0, h - 1))
            score = float(conf[iy, ix])

            features.append(
                {
                    "type": "Feature",
                    "properties": {
                        "class": label,
                        "class_id": int(cid),
                        "score": round(score, 4),
                        "area_m2": round(area_m2, 1),
                        "tile_z": tile.z,
                        "tile_x": tile.x,
                        "tile_y": tile.y,
                        "mpp": round(float(mpp), 3),
                    },
                    "geometry": mapping(poly),
                }
            )

    return features


def merge_features(features: list[dict[str, Any]], dissolve_same_class: bool = False) -> list[dict[str, Any]]:
    if not dissolve_same_class:
        return features
    by_class: dict[str, list] = {}
    for f in features:
        by_class.setdefault(f["properties"]["class"], []).append(shape(f["geometry"]))
    out = []
    for cls, geoms in by_class.items():
        try:
            u = unary_union(geoms)
        except Exception:
            continue
        parts = [u] if u.geom_type == "Polygon" else list(getattr(u, "geoms", []))
        for p in parts:
            if p.is_empty:
                continue
            out.append(
                {
                    "type": "Feature",
                    "properties": {"class": cls},
                    "geometry": mapping(p),
                }
            )
    return out
