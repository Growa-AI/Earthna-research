#!/usr/bin/env python3
"""
Build Qatar land + road mask SQL batches from official CGIS layers.

Land: MunicipalityE union (slight inland buffer to drop sea fringe).
Roads: Qatar_StreetMap_Hybrid_E TRANSPORTATION_Polygon carriageways etc.

Example:
  python ml/build_qatar_masks.py \\
    --land-sql /tmp/qatar_land_mask.sql \\
    --road-dir /tmp/road_batches
"""

from __future__ import annotations

import argparse
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

from shapely.geometry import MultiPolygon, Polygon, mapping, shape
from shapely.ops import unary_union
from shapely.validation import make_valid

MUNI_URL = (
    "https://services.gisqatar.org.qa/server/rest/services/Vector/"
    "MunicipalityE/MapServer/0/query"
)
ROAD_URL = (
    "https://services.gisqatar.org.qa/server/rest/services/Vector/"
    "Qatar_StreetMap_Hybrid_E/MapServer/17/query"
)
ROAD_WHERE = (
    "GFCODE IN ('TGARACWY','TGARRAMP','TGARRDUC','TGARBRDG',"
    "'TGARTRCK','TGARRNWY','TGARTXWY','TGARAPRN')"
)


def fetch_json(url: str) -> dict:
    with urllib.request.urlopen(url, timeout=120) as r:
        return json.load(r)


def build_land_sql(path: Path) -> None:
    qs = urllib.parse.urlencode(
        {
            "where": "1=1",
            "outFields": "ENAME,OBJECTID",
            "returnGeometry": "true",
            "outSR": "4326",
            "f": "geojson",
        }
    )
    fc = fetch_json(f"{MUNI_URL}?{qs}")
    land = make_valid(
        unary_union([make_valid(shape(f["geometry"])) for f in fc["features"]])
    )
    land = make_valid(land.simplify(0.0002, preserve_topology=True).buffer(-0.00015))
    parts = [
        g
        for g in (land.geoms if land.geom_type == "MultiPolygon" else [land])
        if g.area > 0.00004
    ]
    land = MultiPolygon(parts) if len(parts) > 1 else parts[0]
    geom_json = json.dumps(mapping(land), separators=(",", ":"))
    sql = f"""
create table if not exists earthna.qatar_land_mask (
  id smallint primary key default 1 check (id = 1),
  geom geometry(MultiPolygon, 4326) not null,
  source text not null default 'cgis_municipality',
  updated_at timestamptz not null default now()
);
truncate earthna.qatar_land_mask;
insert into earthna.qatar_land_mask (id, geom, source)
values (
  1,
  ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($land${geom_json}$land$), 4326)),
  'cgis_municipality_union'
);
create index if not exists qatar_land_mask_gix on earthna.qatar_land_mask using gist (geom);
"""
    path.write_text(sql, encoding="utf-8")
    print(f"land parts={len(parts)} area={land.area:.4f} → {path}")


def build_road_batches(outdir: Path, page: int = 800, batch_size: int = 500) -> None:
    outdir.mkdir(parents=True, exist_ok=True)
    for old in outdir.glob("*.sql"):
        old.unlink()

    feats: list[dict] = []
    offset = 0
    while True:
        qs = urllib.parse.urlencode(
            {
                "where": ROAD_WHERE,
                "outFields": "OBJECTID,GFCODE,TYPE",
                "returnGeometry": "true",
                "outSR": "4326",
                "f": "geojson",
                "resultOffset": offset,
                "resultRecordCount": page,
                "orderByFields": "OBJECTID",
            }
        )
        data = None
        for attempt in range(4):
            try:
                data = fetch_json(f"{ROAD_URL}?{qs}")
                break
            except Exception as err:
                print("retry", offset, err)
                time.sleep(2 + attempt)
        if data is None:
            raise RuntimeError(f"failed downloading roads at offset {offset}")
        batch = data.get("features") or []
        feats.extend(batch)
        print(
            f"offset={offset} got={len(batch)} total={len(feats)} "
            f"exceeded={data.get('exceededTransferLimit')}"
        )
        if not batch or (not data.get("exceededTransferLimit") and len(batch) < page):
            break
        offset += page
        time.sleep(0.15)

    rows: list[dict] = []
    bi = 0

    def flush() -> None:
        nonlocal rows, bi
        if not rows:
            return
        payload = json.dumps(rows, separators=(",", ":"))
        tag = f"r{bi}"
        while f"${tag}$" in payload:
            tag += "x"
        sql = (
            "insert into earthna.qatar_road_polys (gfcode, geom)\n"
            "select e->>'c', ST_SetSRID(ST_GeomFromGeoJSON((e->'g')::text), 4326)\n"
            f"from jsonb_array_elements(${tag}${payload}${tag}$::jsonb) e;\n"
        )
        (outdir / f"{bi:04d}.sql").write_text(sql, encoding="utf-8")
        bi += 1
        rows = []

    kept = 0
    for f in feats:
        props = f.get("properties") or {}
        try:
            g = shape(f["geometry"])
            if not g.is_valid:
                g = make_valid(g)
            g = g.simplify(0.00004, preserve_topology=True)
            if g.is_empty:
                continue
            if g.geom_type == "GeometryCollection":
                polys = [
                    p
                    for p in g.geoms
                    if isinstance(p, (Polygon, MultiPolygon)) and not p.is_empty
                ]
                if not polys:
                    continue
                g = (
                    polys[0]
                    if len(polys) == 1
                    else MultiPolygon(
                        [p for p in polys if isinstance(p, Polygon)]
                        + [
                            pp
                            for p in polys
                            if isinstance(p, MultiPolygon)
                            for pp in p.geoms
                        ]
                    )
                )
            if g.geom_type not in ("Polygon", "MultiPolygon"):
                continue
            rows.append({"c": props.get("GFCODE") or "TGARACWY", "g": mapping(g)})
            kept += 1
            if len(rows) >= batch_size:
                flush()
        except Exception:
            continue
    flush()
    print(f"roads kept={kept} batches={bi} → {outdir}")


def main() -> int:
    p = argparse.ArgumentParser()
    p.add_argument("--land-sql", default="/tmp/qatar_land_mask.sql")
    p.add_argument("--road-dir", default="/tmp/road_batches")
    p.add_argument("--skip-roads", action="store_true")
    args = p.parse_args()
    build_land_sql(Path(args.land_sql))
    if not args.skip_roads:
        build_road_batches(Path(args.road_dir))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
