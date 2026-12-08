#!/usr/bin/env python3
"""
Single-file Qatar vegetation / crop scanner (GPU neural net).

Scans Esri World Imagery tiles across a bbox (default: Qatar), classifies
pixels with a compact U-Net (+ spectral prior), excludes water, and writes
importable GeoJSON polygons + optional CSV centroids.

Classes: tree_canopy, lawn_turf, crop_field, scrub, mangrove, greenhouse
(water is detected then dropped from export by default)

Examples:
  python ml/scan_qatar_vegetation.py --bbox 51.48,25.28,51.58,25.38 --zoom 17 \\
      --out data/veg_scan/doha.geojson --device auto

  python ml/scan_qatar_vegetation.py --device cuda --zoom 16 \\
      --out data/veg_scan/qatar_vegetation.geojson \\
      --csv data/veg_scan/qatar_vegetation_centroids.csv

  python ml/scan_qatar_vegetation.py train --images ./labels/images \\
      --masks ./labels/masks --out ./weights/qatar_veg.pt --device cuda

Deps: pip install torch torchvision numpy Pillow shapely tqdm requests opencv-python-headless
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import time
from collections import Counter
from dataclasses import dataclass
from io import BytesIO
from pathlib import Path
from typing import Any, Iterator

import numpy as np
import requests
import torch
import torch.nn as nn
import torch.nn.functional as F
from PIL import Image
from shapely.geometry import Polygon, mapping
from tqdm import tqdm

# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------

QATAR_BBOX = (50.70, 24.40, 51.70, 26.20)

CLASS_NAMES = [
    "background",  # 0
    "tree_canopy",  # 1
    "lawn_turf",  # 2
    "crop_field",  # 3
    "scrub",  # 4
    "mangrove",  # 5
    "greenhouse",  # 6
    "water",  # 7
]
NUM_CLASSES = len(CLASS_NAMES)
EXPORT_CLASSES = {
    1: "tree_canopy",
    2: "lawn_turf",
    3: "crop_field",
    4: "scrub",
    5: "mangrove",
    6: "greenhouse",
}

ESRI_URL = (
    "https://services.arcgisonline.com/ArcGIS/rest/services/"
    "World_Imagery/MapServer/tile/{z}/{y}/{x}"
)


# ---------------------------------------------------------------------------
# Tiles
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class TileRef:
    z: int
    x: int
    y: int

    @property
    def west(self) -> float:
        return self.x / (2**self.z) * 360.0 - 180.0

    @property
    def east(self) -> float:
        return (self.x + 1) / (2**self.z) * 360.0 - 180.0

    @property
    def north(self) -> float:
        n = math.pi - 2.0 * math.pi * self.y / (2**self.z)
        return math.degrees(math.atan(math.sinh(n)))

    @property
    def south(self) -> float:
        n = math.pi - 2.0 * math.pi * (self.y + 1) / (2**self.z)
        return math.degrees(math.atan(math.sinh(n)))


def lonlat_to_tile(lon: float, lat: float, z: int) -> tuple[int, int]:
    n = 2**z
    x = int((lon + 180.0) / 360.0 * n)
    lat_r = math.radians(lat)
    y = int((1.0 - math.log(math.tan(lat_r) + 1.0 / math.cos(lat_r)) / math.pi) / 2.0 * n)
    return max(0, min(n - 1, x)), max(0, min(n - 1, y))


def iter_tiles(
    west: float,
    south: float,
    east: float,
    north: float,
    zoom: int,
    max_tiles: int | None = None,
) -> Iterator[TileRef]:
    x0, y1 = lonlat_to_tile(west, south, zoom)
    x1, y0 = lonlat_to_tile(east, north, zoom)
    xa, xb = min(x0, x1), max(x0, x1)
    ya, yb = min(y0, y1), max(y0, y1)
    count = 0
    for y in range(ya, yb + 1):
        for x in range(xa, xb + 1):
            yield TileRef(z=zoom, x=x, y=y)
            count += 1
            if max_tiles is not None and count >= max_tiles:
                return


def fetch_tile_rgb(tile: TileRef, session: requests.Session) -> np.ndarray | None:
    url = ESRI_URL.format(z=tile.z, x=tile.x, y=tile.y)
    try:
        r = session.get(url, timeout=20)
        if not r.ok:
            return None
        img = Image.open(BytesIO(r.content)).convert("RGB")
        return np.asarray(img, dtype=np.uint8)
    except Exception:
        return None


def meters_per_pixel(lat: float, zoom: int) -> float:
    return (math.cos(math.radians(lat)) * 2 * math.pi * 6378137) / (256 * (2**zoom))


# ---------------------------------------------------------------------------
# Water mask
# ---------------------------------------------------------------------------


def water_mask_rgb(rgb: np.ndarray) -> np.ndarray:
    r = rgb[..., 0].astype(np.float32)
    g = rgb[..., 1].astype(np.float32)
    b = rgb[..., 2].astype(np.float32)
    mean = (r + g + b) / 3.0
    blue_dom = (b > g + 12) & (b > r + 18) & (b > 70)
    turquoise = (b > 90) & (g > 70) & (b >= g - 5) & (b > r + 10) & (mean < 180)
    dark_water = (mean < 55) & (b >= g) & (b >= r - 5)
    return blue_dom | turquoise | dark_water


# ---------------------------------------------------------------------------
# Neural net
# ---------------------------------------------------------------------------


class ConvBlock(nn.Module):
    def __init__(self, cin: int, cout: int):
        super().__init__()
        self.net = nn.Sequential(
            nn.Conv2d(cin, cout, 3, padding=1, bias=False),
            nn.BatchNorm2d(cout),
            nn.ReLU(inplace=True),
            nn.Conv2d(cout, cout, 3, padding=1, bias=False),
            nn.BatchNorm2d(cout),
            nn.ReLU(inplace=True),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x)


class QatarVegUNet(nn.Module):
    def __init__(self, in_ch: int = 3, n_classes: int = NUM_CLASSES, base: int = 32):
        super().__init__()
        self.enc1 = ConvBlock(in_ch, base)
        self.enc2 = ConvBlock(base, base * 2)
        self.enc3 = ConvBlock(base * 2, base * 4)
        self.enc4 = ConvBlock(base * 4, base * 8)
        self.pool = nn.MaxPool2d(2)
        self.bottleneck = ConvBlock(base * 8, base * 16)
        self.up4 = nn.ConvTranspose2d(base * 16, base * 8, 2, stride=2)
        self.dec4 = ConvBlock(base * 16, base * 8)
        self.up3 = nn.ConvTranspose2d(base * 8, base * 4, 2, stride=2)
        self.dec3 = ConvBlock(base * 8, base * 4)
        self.up2 = nn.ConvTranspose2d(base * 4, base * 2, 2, stride=2)
        self.dec2 = ConvBlock(base * 4, base * 2)
        self.up1 = nn.ConvTranspose2d(base * 2, base, 2, stride=2)
        self.dec1 = ConvBlock(base * 2, base)
        self.head = nn.Conv2d(base, n_classes, 1)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        e1 = self.enc1(x)
        e2 = self.enc2(self.pool(e1))
        e3 = self.enc3(self.pool(e2))
        e4 = self.enc4(self.pool(e3))
        b = self.bottleneck(self.pool(e4))
        d4 = self.dec4(torch.cat([self.up4(b), e4], dim=1))
        d3 = self.dec3(torch.cat([self.up3(d4), e3], dim=1))
        d2 = self.dec2(torch.cat([self.up2(d3), e2], dim=1))
        d1 = self.dec1(torch.cat([self.up1(d2), e1], dim=1))
        return self.head(d1)


def pick_device(name: str = "auto") -> torch.device:
    if name == "cpu":
        return torch.device("cpu")
    if name == "cuda":
        if not torch.cuda.is_available():
            raise RuntimeError("CUDA requested but not available")
        return torch.device("cuda")
    if name == "mps":
        if not getattr(torch.backends, "mps", None) or not torch.backends.mps.is_available():
            raise RuntimeError("MPS requested but not available")
        return torch.device("mps")
    if torch.cuda.is_available():
        return torch.device("cuda")
    if getattr(torch.backends, "mps", None) and torch.backends.mps.is_available():
        return torch.device("mps")
    return torch.device("cpu")


def load_model(weights: str | None, device: torch.device) -> QatarVegUNet:
    model = QatarVegUNet()
    if weights:
        state = torch.load(weights, map_location=device)
        model.load_state_dict(state["model"] if isinstance(state, dict) and "model" in state else state)
    model.to(device)
    model.eval()
    return model


def spectral_prior_logits(rgb: np.ndarray) -> np.ndarray:
    r = rgb[..., 0].astype(np.float32)
    g = rgb[..., 1].astype(np.float32)
    b = rgb[..., 2].astype(np.float32)
    mean = (r + g + b) / 3.0
    exg = (2 * g - r - b) / (r + g + b + 1.0)
    darkness = 1.0 - mean / 255.0
    wm = water_mask_rgb(rgb)
    h, w = r.shape
    scores = np.zeros((h, w, NUM_CLASSES), dtype=np.float32)
    scores[..., 0] = 0.15
    scores[..., 1] = 0.55 * (mean < 120).astype(np.float32) + 0.35 * np.clip(exg + 0.05, 0, 1) + 0.45 * darkness
    scores[..., 2] = 0.65 * np.clip(exg, 0, 1) + 0.25 * ((mean > 70) & (mean < 170)).astype(np.float32) - 0.25 * (mean < 60).astype(np.float32)
    scores[..., 3] = 0.45 * np.clip(exg + 0.02, 0, 1) + 0.25 * ((g > r - 5) & (g > 50)).astype(np.float32) + 0.15 * ((mean > 80) & (mean < 160)).astype(np.float32)
    scores[..., 4] = 0.35 * np.clip(exg, 0, 1) * (mean < 140).astype(np.float32)
    scores[..., 5] = 0.4 * (mean < 100).astype(np.float32) + 0.35 * np.clip(exg, 0, 1) + 0.2 * (b > 40).astype(np.float32)
    scores[..., 6] = 0.5 * ((mean > 170) & (np.abs(r - g) < 25) & (b > 140)).astype(np.float32)
    scores[..., 7] = wm.astype(np.float32) * 2.5
    scores[wm, 1:7] = -1.0
    return scores


@torch.no_grad()
def predict_tile(
    model: QatarVegUNet,
    rgb: np.ndarray,
    device: torch.device,
    conf_threshold: float = 0.22,
    blend_prior: float = 0.55,
) -> tuple[np.ndarray, np.ndarray]:
    x = torch.from_numpy(rgb.astype(np.float32) / 255.0).permute(2, 0, 1).unsqueeze(0).to(device)
    logits = model(x)
    if logits.shape[-2:] != x.shape[-2:]:
        logits = F.interpolate(logits, size=x.shape[-2:], mode="bilinear", align_corners=False)
    nn_prob = torch.softmax(logits, dim=1)[0].detach().cpu().numpy()

    prior = spectral_prior_logits(rgb)
    prior_t = np.moveaxis(prior, -1, 0)
    prior_t = prior_t - prior_t.max(axis=0, keepdims=True)
    prior_prob = np.exp(prior_t)
    prior_prob = prior_prob / (prior_prob.sum(axis=0, keepdims=True) + 1e-6)

    mix = (1.0 - blend_prior) * nn_prob + blend_prior * prior_prob
    conf = mix.max(axis=0)
    cls = mix.argmax(axis=0).astype(np.uint8)
    cls[conf < conf_threshold] = 0
    wm = water_mask_rgb(rgb)
    cls[wm] = 7
    conf[wm] = 1.0
    return cls, conf.astype(np.float32)


# ---------------------------------------------------------------------------
# Vectorize + export
# ---------------------------------------------------------------------------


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
            from shapely.ops import unary_union

            ys, xs = np.where(mask > 0)
            step = 2
            cells = []
            for y, x in zip(ys[::step], xs[::step]):
                lon0, lat0 = _pixel_to_lonlat(x - 0.5, y - 0.5, tile, size=w)
                lon1, lat1 = _pixel_to_lonlat(x + 0.5, y + 0.5, tile, size=w)
                cells.append(
                    Polygon([(lon0, lat0), (lon1, lat0), (lon1, lat1), (lon0, lat1), (lon0, lat0)])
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


def write_outputs(
    out: Path,
    features: list[dict[str, Any]],
    meta: dict[str, Any],
    csv_path: Path | None,
) -> None:
    out.parent.mkdir(parents=True, exist_ok=True)
    fc = {"type": "FeatureCollection", "features": features, "properties": meta}
    out.write_text(json.dumps(fc), encoding="utf-8")

    counts = Counter((f.get("properties") or {}).get("class") for f in features)
    manifest = {**meta, "feature_count": len(features), "class_counts": dict(counts)}
    out.with_suffix(".manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    if csv_path:
        csv_path.parent.mkdir(parents=True, exist_ok=True)
        with csv_path.open("w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(
                f,
                fieldnames=["lon", "lat", "class", "score", "area_m2", "tile_z", "tile_x", "tile_y"],
            )
            w.writeheader()
            for feat in features:
                geom = feat.get("geometry") or {}
                props = feat.get("properties") or {}
                coords = ((geom.get("coordinates") or [[]])[0]) or []
                if len(coords) < 3:
                    continue
                xs = [c[0] for c in coords[:-1]]
                ys = [c[1] for c in coords[:-1]]
                w.writerow(
                    {
                        "lon": f"{sum(xs)/len(xs):.7f}",
                        "lat": f"{sum(ys)/len(ys):.7f}",
                        "class": props.get("class"),
                        "score": props.get("score"),
                        "area_m2": props.get("area_m2"),
                        "tile_z": props.get("tile_z"),
                        "tile_x": props.get("tile_x"),
                        "tile_y": props.get("tile_y"),
                    }
                )


# ---------------------------------------------------------------------------
# Scan / train
# ---------------------------------------------------------------------------


def run_scan(args: argparse.Namespace) -> int:
    west, south, east, north = (float(x) for x in args.bbox.split(","))
    device = pick_device(args.device)
    print(f"device={device} zoom={args.zoom} bbox={west},{south},{east},{north}")

    model = load_model(args.weights, device)
    blend_prior = 0.15 if args.weights else 0.72
    tiles = list(iter_tiles(west, south, east, north, args.zoom, args.max_tiles))
    print(f"tiles={len(tiles)}")

    session = requests.Session()
    features: list[dict[str, Any]] = []
    t0 = time.time()
    for tile in tqdm(tiles, desc="scan"):
        rgb = fetch_tile_rgb(tile, session)
        if rgb is None:
            continue
        cls, conf = predict_tile(
            model,
            rgb,
            device=device,
            conf_threshold=args.conf,
            blend_prior=blend_prior,
        )
        features.extend(
            mask_to_polygons(
                cls,
                conf,
                tile,
                min_area_m2=args.min_area_m2,
                include_water=args.include_water,
            )
        )

    meta = {
        "generator": "scan_qatar_vegetation.py",
        "device": str(device),
        "zoom": args.zoom,
        "bbox": [west, south, east, north],
        "weights": args.weights,
        "blend_prior": blend_prior,
        "elapsed_s": round(time.time() - t0, 2),
        "tile_count": len(tiles),
        "note": "Water masked out of vegetation classes. Import GeoJSON as a layer.",
    }
    out = Path(args.out)
    write_outputs(out, features, meta, Path(args.csv) if args.csv else None)
    print(f"wrote {len(features)} features → {out}")
    if args.csv:
        print(f"wrote centroids → {args.csv}")
    return 0


def run_train(args: argparse.Namespace) -> int:
    from torch.utils.data import DataLoader, Dataset

    class VegMaskDataset(Dataset):
        def __init__(self, images: Path, masks: Path):
            self.images = sorted(
                [p for p in images.iterdir() if p.suffix.lower() in {".png", ".jpg", ".jpeg", ".tif"}]
            )
            self.masks = masks
            if not self.images:
                raise FileNotFoundError(f"No images in {images}")

        def __len__(self) -> int:
            return len(self.images)

        def __getitem__(self, idx: int):
            ip = self.images[idx]
            mp = self.masks / f"{ip.stem}.png"
            if not mp.exists():
                mp = self.masks / ip.name
            rgb = np.asarray(Image.open(ip).convert("RGB"), dtype=np.uint8)
            mask = np.asarray(Image.open(mp).convert("L"), dtype=np.uint8)
            if mask.shape != rgb.shape[:2]:
                mask = np.array(
                    Image.fromarray(mask).resize((rgb.shape[1], rgb.shape[0]), Image.NEAREST)
                )
            x = torch.from_numpy(rgb.astype(np.float32) / 255.0).permute(2, 0, 1)
            y = torch.clamp(torch.from_numpy(mask.astype(np.int64)), 0, NUM_CLASSES - 1)
            return x, y

    device = pick_device(args.device)
    ds = VegMaskDataset(Path(args.images), Path(args.masks))
    dl = DataLoader(ds, batch_size=4, shuffle=True, num_workers=0)
    model = QatarVegUNet().to(device)
    opt = torch.optim.AdamW(model.parameters(), lr=args.lr)
    model.train()
    for epoch in range(args.epochs):
        total = 0.0
        n = 0
        for x, y in dl:
            x, y = x.to(device), y.to(device)
            opt.zero_grad()
            logits = model(x)
            if logits.shape[-2:] != y.shape[-2:]:
                logits = F.interpolate(logits, size=y.shape[-2:], mode="bilinear", align_corners=False)
            loss = F.cross_entropy(logits, y)
            loss.backward()
            opt.step()
            total += float(loss.item())
            n += 1
        print(f"epoch {epoch+1}/{args.epochs} loss={total / max(1, n):.4f}")

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    torch.save({"model": model.state_dict(), "num_classes": NUM_CLASSES}, out)
    print(f"wrote weights → {out}")
    return 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        description="Single-file Qatar vegetation/crop GPU scan → GeoJSON/CSV",
    )
    sub = p.add_subparsers(dest="cmd")

    # Default scan args also work without subcommand for convenience.
    p.add_argument("--bbox", default=",".join(str(x) for x in QATAR_BBOX))
    p.add_argument("--zoom", type=int, default=16)
    p.add_argument("--out", default="data/veg_scan/qatar_vegetation.geojson")
    p.add_argument("--csv", default=None)
    p.add_argument("--device", default="auto", choices=["auto", "cuda", "cpu", "mps"])
    p.add_argument("--weights", default=None)
    p.add_argument("--max-tiles", type=int, default=None)
    p.add_argument("--min-area-m2", type=float, default=12.0)
    p.add_argument("--conf", type=float, default=0.22)
    p.add_argument("--include-water", action="store_true")

    t = sub.add_parser("train", help="Fine-tune U-Net on labeled RGB/mask pairs")
    t.add_argument("--images", required=True)
    t.add_argument("--masks", required=True)
    t.add_argument("--out", required=True)
    t.add_argument("--epochs", type=int, default=20)
    t.add_argument("--device", default="auto")
    t.add_argument("--lr", type=float, default=1e-3)
    return p


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    if args.cmd == "train":
        return run_train(args)
    return run_scan(args)


if __name__ == "__main__":
    raise SystemExit(main())
