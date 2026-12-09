#!/usr/bin/env python3
"""
Import a large qatar_vegetation.geojson (e.g. from Google Drive) into
earthna.nn_vegetation via the Supabase SQL editor / service role.

This script only *prepares* filtered SQL batches. Apply them with:
  - Supabase MCP execute_sql / SQL editor, or
  - psql $DATABASE_URL -f batch.sql

Example:
  python ml/import_drive_veg_geojson.py \\
    --input /path/to/qatar_vegetation.geojson \\
    --out-dir /tmp/nn_sql \\
    --min-area 8 --max-area 80000 --simplify 0.00001
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import ijson
from shapely.geometry import MultiPolygon, Polygon, mapping, shape
from shapely.validation import make_valid


def main() -> int:
    p = argparse.ArgumentParser()
    p.add_argument("--input", required=True)
    p.add_argument("--out-dir", default="/tmp/nn_sql")
    p.add_argument("--min-area", type=float, default=8)
    p.add_argument("--max-area", type=float, default=80000)
    p.add_argument("--batch-size", type=int, default=700)
    p.add_argument("--simplify", type=float, default=0.00001)
    args = p.parse_args()

    out = Path(args.out_dir)
    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob("*.sql"):
        old.unlink()

    batch: list[dict] = []
    batch_i = 0
    kept = skipped = 0

    def flush() -> None:
        nonlocal batch, batch_i
        if not batch:
            return
        payload = json.dumps(batch, separators=(",", ":"))
        tag = f"j{batch_i}"
        while f"${tag}$" in payload:
            tag += "x"
        sql = (
            "insert into earthna.nn_vegetation (class, class_id, score, area_m2, geom)\n"
            "select e->>'c', (e->>'i')::smallint, (e->>'s')::real, (e->>'a')::real,\n"
            "       ST_SetSRID(ST_GeomFromGeoJSON((e->'g')::text), 4326)\n"
            f"from jsonb_array_elements(${tag}${payload}${tag}$::jsonb) e;\n"
        )
        (out / f"{batch_i:04d}.sql").write_text(sql, encoding="utf-8")
        batch_i += 1
        batch = []

    with open(args.input, "rb") as f:
        for feat in ijson.items(f, "features.item"):
            props = feat.get("properties") or {}
            a = float(props.get("area_m2") or 0)
            cls = props.get("class") or "tree_canopy"
            if a < args.min_area or a > args.max_area or cls == "water":
                skipped += 1
                continue
            try:
                g = shape(feat["geometry"])
                if not g.is_valid:
                    g = make_valid(g)
                g = g.simplify(args.simplify, preserve_topology=True)
                if g.is_empty:
                    skipped += 1
                    continue
                if g.geom_type == "GeometryCollection":
                    polys = [
                        p for p in g.geoms if isinstance(p, (Polygon, MultiPolygon)) and not p.is_empty
                    ]
                    if not polys:
                        skipped += 1
                        continue
                    g = polys[0] if len(polys) == 1 else MultiPolygon(
                        [p for p in polys if isinstance(p, Polygon)]
                        + [pp for p in polys if isinstance(p, MultiPolygon) for pp in p.geoms]
                    )
                if g.geom_type not in ("Polygon", "MultiPolygon"):
                    skipped += 1
                    continue
                out_cls = cls
                out_id = int(props.get("class_id") or 1)
                if a >= 8000:
                    out_cls = "lawn_turf"
                    out_id = 2
                elif a >= 2500:
                    out_cls = "scrub"
                    out_id = 4
                batch.append(
                    {
                        "c": out_cls,
                        "i": out_id,
                        "s": float(props.get("score") or 0),
                        "a": round(float(a), 1),
                        "g": mapping(g),
                    }
                )
                kept += 1
                if len(batch) >= args.batch_size:
                    flush()
            except Exception:
                skipped += 1

    flush()
    print(f"kept={kept} skipped={skipped} batches={batch_i} → {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
