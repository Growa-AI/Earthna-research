from __future__ import annotations

import csv
import json
from collections import Counter
from pathlib import Path
from typing import Any


def write_geojson(path: Path, features: list[dict[str, Any]], meta: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fc = {
        "type": "FeatureCollection",
        "features": features,
        "properties": meta,
    }
    path.write_text(json.dumps(fc), encoding="utf-8")


def write_centroids_csv(path: Path, features: list[dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(
            f,
            fieldnames=["lon", "lat", "class", "score", "area_m2", "tile_z", "tile_x", "tile_y"],
        )
        w.writeheader()
        for feat in features:
            geom = feat.get("geometry") or {}
            props = feat.get("properties") or {}
            # centroid from polygon exterior mean (simple)
            coords = ((geom.get("coordinates") or [[]])[0]) or []
            if len(coords) < 3:
                continue
            xs = [c[0] for c in coords[:-1]]
            ys = [c[1] for c in coords[:-1]]
            lon = sum(xs) / len(xs)
            lat = sum(ys) / len(ys)
            w.writerow(
                {
                    "lon": f"{lon:.7f}",
                    "lat": f"{lat:.7f}",
                    "class": props.get("class"),
                    "score": props.get("score"),
                    "area_m2": props.get("area_m2"),
                    "tile_z": props.get("tile_z"),
                    "tile_x": props.get("tile_x"),
                    "tile_y": props.get("tile_y"),
                }
            )


def write_manifest(path: Path, meta: dict[str, Any], features: list[dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    counts = Counter((f.get("properties") or {}).get("class") for f in features)
    payload = {**meta, "feature_count": len(features), "class_counts": dict(counts)}
    path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
