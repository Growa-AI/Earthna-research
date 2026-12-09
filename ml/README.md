# Qatar vegetation scan (single script)

## 1. Scan → GeoJSON

`scan_qatar_vegetation.py` — GPU neural net → GeoJSON + CSV.

```bash
pip install -r ml/requirements-veg-scan.txt
python ml/scan_qatar_vegetation.py --device cuda \
  --out data/veg_scan/qatar_vegetation.geojson \
  --csv data/veg_scan/qatar_vegetation_centroids.csv
```

## 2. Import GeoJSON (e.g. from Google Drive) → PostGIS

CityView mode **`nn_vegetation`** reads `earthna.nn_vegetation` via `/api/vegetation/nn`.

```bash
# after downloading qatar_vegetation.geojson from Drive
python ml/import_drive_veg_geojson.py \
  --input /path/to/qatar_vegetation.geojson \
  --out-dir /tmp/nn_sql \
  --min-area 8 --max-area 80000 --simplify 0.00001
# apply each /tmp/nn_sql/*.sql in the Supabase SQL editor (or MCP execute_sql)
```

Filters plant-scale polygons (drops water + oversized blobs), simplifies rings
lightly to keep canopy outline fidelity, and writes insert batches for
`earthna.nn_vegetation`.

Classes: `tree_canopy`, `lawn_turf`, `crop_field`, `scrub`, `mangrove`, `greenhouse`

## 3. Land + road masks (hide sea / outside Qatar / on roads)

```bash
python ml/build_qatar_masks.py \
  --land-sql /tmp/qatar_land_mask.sql \
  --road-dir /tmp/road_batches
# apply land SQL once, then each road batch
```

Uses CGIS MunicipalityE for Qatar land and StreetMap Hybrid transportation
polygons for carriageways. CityView RPC keeps only land features whose centroid
is not on a road polygon.
