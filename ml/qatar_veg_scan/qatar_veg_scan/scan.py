from __future__ import annotations

import argparse
import time
from pathlib import Path

import requests
from tqdm import tqdm

from .config import QATAR_BBOX, ScanConfig
from .export import write_centroids_csv, write_geojson, write_manifest
from .model import load_model, pick_device, predict_tile
from .tiles import fetch_tile_rgb, iter_tiles
from .vectorize import mask_to_polygons


def run_scan(args: argparse.Namespace) -> int:
    west, south, east, north = (float(x) for x in args.bbox.split(","))
    cfg = ScanConfig(
        west=west,
        south=south,
        east=east,
        north=north,
        zoom=args.zoom,
        min_area_m2=args.min_area_m2,
        include_water=args.include_water,
        max_tiles=args.max_tiles,
        batch_tiles=args.batch_tiles,
        conf_threshold=args.conf,
    )

    device = pick_device(args.device)
    print(f"device={device} zoom={cfg.zoom} bbox={cfg.west},{cfg.south},{cfg.east},{cfg.north}")

    model = load_model(args.weights, device)
    blend_prior = 0.15 if args.weights else 0.72

    tiles = list(
        iter_tiles(cfg.west, cfg.south, cfg.east, cfg.north, cfg.zoom, cfg.max_tiles)
    )
    print(f"tiles={len(tiles)}")

    session = requests.Session()
    features = []
    t0 = time.time()

    for tile in tqdm(tiles, desc="scan"):
        rgb = fetch_tile_rgb(tile, session=session)
        if rgb is None:
            continue
        cls, conf = predict_tile(
            model,
            rgb,
            device=device,
            conf_threshold=cfg.conf_threshold,
            blend_prior=blend_prior,
        )
        feats = mask_to_polygons(
            cls,
            conf,
            tile,
            min_area_m2=cfg.min_area_m2,
            include_water=cfg.include_water,
        )
        features.extend(feats)

    elapsed = time.time() - t0
    out = Path(args.out)
    meta = {
        "generator": "qatar_veg_scan",
        "device": str(device),
        "zoom": cfg.zoom,
        "bbox": [cfg.west, cfg.south, cfg.east, cfg.north],
        "weights": args.weights,
        "blend_prior": blend_prior,
        "elapsed_s": round(elapsed, 2),
        "tile_count": len(tiles),
        "note": "Water masked out of vegetation classes. Import GeoJSON as a layer.",
    }
    write_geojson(out, features, meta)
    write_manifest(out.with_suffix(".manifest.json"), meta, features)
    if args.csv:
        write_centroids_csv(Path(args.csv), features)

    print(f"wrote {len(features)} features → {out}")
    if args.csv:
        print(f"wrote centroids → {args.csv}")
    return 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        prog="qatar_veg_scan",
        description="Scan Qatar imagery with a GPU neural net and export vegetation/crop polygons",
    )
    sub = p.add_subparsers(dest="cmd", required=True)

    s = sub.add_parser("scan", help="Run nationwide / AOI vegetation scan")
    s.add_argument(
        "--bbox",
        default=",".join(str(x) for x in QATAR_BBOX),
        help="west,south,east,north (default: Qatar envelope)",
    )
    s.add_argument("--zoom", type=int, default=16)
    s.add_argument("--out", required=True, help="Output GeoJSON path")
    s.add_argument("--csv", default=None, help="Optional centroids CSV")
    s.add_argument("--device", default="auto", choices=["auto", "cuda", "cpu", "mps"])
    s.add_argument("--weights", default=None, help="Optional fine-tuned .pt checkpoint")
    s.add_argument("--max-tiles", type=int, default=None)
    s.add_argument("--batch-tiles", type=int, default=4)
    s.add_argument("--min-area-m2", type=float, default=12.0)
    s.add_argument("--conf", type=float, default=0.22)
    s.add_argument(
        "--include-water",
        action="store_true",
        help="Also export water polygons (default: exclude)",
    )
    s.set_defaults(func=run_scan)

    t = sub.add_parser("train", help="Fine-tune U-Net on labeled RGB/mask pairs")
    t.add_argument("--images", required=True, help="Folder of RGB tiles (.png/.jpg)")
    t.add_argument("--masks", required=True, help="Folder of uint8 class masks (same names)")
    t.add_argument("--out", required=True, help="Output weights .pt")
    t.add_argument("--epochs", type=int, default=20)
    t.add_argument("--device", default="auto")
    t.add_argument("--lr", type=float, default=1e-3)
    from .train import run_train

    t.set_defaults(func=run_train)
    return p


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    return int(args.func(args))
