# Qatar vegetation & crop NN scan

Nationwide offline scanner that tiles Qatar imagery, runs a **GPU neural net**
(CPU fallback), and writes **importable GeoJSON / CSV coordinates** for:

| Class id | Label | Use |
|---|---|---|
| `tree_canopy` | Tree / shrub canopy | Individual / clustered woody plants |
| `lawn_turf` | Lawn / amenity turf | Parks, medians, golf-like turf |
| `crop_field` | Cultivated crops | Open-field agriculture |
| `scrub` | Sparse scrub / rangeland | Semi-natural green |
| `mangrove` | Mangrove-like coastal green | Intertidal green (not open water) |
| `greenhouse` | Plastic / glass houses | Protected agriculture |
| `water` | Water (masked out of export by default) | Hard exclude |

This is **not** the live CityView `/api/plants/detect` path. It produces a
static layer you import into CGIS / CityView / QGIS.

## Quick start (GPU)

```bash
cd ml/qatar_veg_scan
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Smoke test on a small Doha window (CPU or CUDA)
python -m qatar_veg_scan scan \
  --bbox 51.48,25.28,51.58,25.38 \
  --zoom 17 \
  --out ../../data/veg_scan/doha_smoke.geojson \
  --device auto

# Full Qatar envelope (long; needs GPU for practical runtime)
python -m qatar_veg_scan scan \
  --bbox 50.7,24.4,51.7,26.2 \
  --zoom 16 \
  --out ../../data/veg_scan/qatar_vegetation.geojson \
  --csv ../../data/veg_scan/qatar_vegetation_centroids.csv \
  --device cuda \
  --batch-tiles 8
```

### Outputs

- `*.geojson` — `FeatureCollection` of canopy / field polygons with `class`, `score`, `area_m2`
- `*_centroids.csv` — `lon,lat,class,score,area_m2` for point import
- `*.manifest.json` — bbox, zoom, device, class counts, model name

## Model

Default: lightweight **U-Net** (`qatar_veg_unet`) on RGB Esri World Imagery tiles.

- `--device cuda` uses GPU when available
- Water is rejected by a spectral water mask **before** vectorization (stops sea polygons)
- Optional `--weights path.pt` loads a fine-tuned checkpoint

Fine-tune later with labeled masks:

```bash
python -m qatar_veg_scan train --images ./labels/images --masks ./labels/masks --out ./weights/qatar_veg.pt
```

## Import into CityView / GIS

1. Open the GeoJSON in QGIS → style by `class`
2. Or upload polygons to a Feature service / PostGIS and point a CityView mode at that URL
3. Centroids CSV can seed OSM-style plant points

## Notes

- Esri World Imagery tiles are RGB only — crop *species* need Sentinel-2 / Planet + labeled training for higher fidelity
- Full-country z17+ is large; start with municipal AOIs, then expand
- Respect imagery ToS / licensing for production redistribution
