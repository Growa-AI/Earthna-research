# Qatar vegetation scan (single script)

Everything lives in **`scan_qatar_vegetation.py`** — one file, GPU neural net,
GeoJSON + CSV export.

```bash
pip install -r ml/requirements-veg-scan.txt

# Small AOI
python ml/scan_qatar_vegetation.py \
  --bbox 51.48,25.28,51.58,25.38 \
  --zoom 17 \
  --device auto \
  --out data/veg_scan/doha.geojson \
  --csv data/veg_scan/doha_centroids.csv

# Full Qatar (use CUDA)
python ml/scan_qatar_vegetation.py \
  --bbox 50.7,24.4,51.7,26.2 \
  --zoom 16 \
  --device cuda \
  --out data/veg_scan/qatar_vegetation.geojson \
  --csv data/veg_scan/qatar_vegetation_centroids.csv
```

Classes: `tree_canopy`, `lawn_turf`, `crop_field`, `scrub`, `mangrove`, `greenhouse`  
Water is detected and **excluded** from export by default.
