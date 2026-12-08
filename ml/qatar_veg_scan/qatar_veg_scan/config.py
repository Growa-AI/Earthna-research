from __future__ import annotations

from dataclasses import dataclass

# Approximate Qatar land envelope (WGS84).
QATAR_BBOX = (50.70, 24.40, 51.70, 26.20)

# Class taxonomy written into GeoJSON / CSV.
CLASS_NAMES = [
    "background",  # 0 — bare / built / ignore
    "tree_canopy",  # 1
    "lawn_turf",  # 2
    "crop_field",  # 3
    "scrub",  # 4
    "mangrove",  # 5
    "greenhouse",  # 6
    "water",  # 7 — masked from export by default
]

# Export-facing vegetation classes (water/background dropped).
EXPORT_CLASSES = {
    1: "tree_canopy",
    2: "lawn_turf",
    3: "crop_field",
    4: "scrub",
    5: "mangrove",
    6: "greenhouse",
}

CLASS_COLORS = {
    "tree_canopy": "#00FF6A",
    "lawn_turf": "#7CFF3A",
    "crop_field": "#C6FF00",
    "scrub": "#A8E063",
    "mangrove": "#1DE9B6",
    "greenhouse": "#FFD54F",
    "water": "#29B6F6",
    "background": "#000000",
}


@dataclass(frozen=True)
class ScanConfig:
    west: float
    south: float
    east: float
    north: float
    zoom: int = 16
    min_area_m2: float = 12.0
    include_water: bool = False
    max_tiles: int | None = None
    batch_tiles: int = 4
    conf_threshold: float = 0.22
